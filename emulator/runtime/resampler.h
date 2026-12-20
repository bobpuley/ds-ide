#pragma once
// Resampler (FR-DEV-52): streaming stereo sample-rate converter between the
// host device rate and the effect rate (DaisySeed::SetAudioSampleRate).
//
// Windowed-sinc (Blackman window, 8 zero crossings each side) evaluated from
// a precomputed polyphase table with linear interpolation between phases.
// When downsampling, the kernel is stretched so the cutoff sits below the
// output Nyquist (anti-aliasing). Quality target: "audibly transparent for
// monitoring" (03_requirements FR-DEV-52), not mastering grade.
//
// The read position advances by in_rate/out_rate exactly, in integer units of
// 1/out_rate input frames, so the long-run frame count never drifts.
//
// Real-time safety: configure() allocates (call it before the stream
// starts); reset(), push(), pull() and outputAvailable() never allocate, lock
// or block.

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <numeric>
#include <vector>

namespace daisy_emu {

class Resampler {
public:
    static constexpr int    kZeroCrossings = 8;    // per side, at the cutoff
    static constexpr int    kPhases        = 256;  // table resolution between input frames
    static constexpr double kCutoff        = 0.9;  // fraction of the lower Nyquist kept
    static constexpr double kPi            = 3.14159265358979323846;

    // Non-RT. `max_push_frames` is the largest push() between two pull()s
    // the caller needs; `extra_frames` adds headroom for frames the caller
    // keeps buffered on purpose (RateAdapter's priming).
    void configure(uint32_t in_rate, uint32_t out_rate, size_t max_push_frames,
                   size_t extra_frames = 0) {
        in_rate_  = std::max<uint32_t>(in_rate, 1);
        out_rate_ = std::max<uint32_t>(out_rate, 1);
        const uint32_t g = std::gcd(in_rate_, out_rate_);
        in_q_  = in_rate_ / g;   // the position advances in_q_/out_q_ input frames per output
        out_q_ = out_rate_ / g;

        // Cutoff as a fraction of the input rate (cycles/sample, <= 0.5).
        const double ratio = std::min(1.0, static_cast<double>(out_rate_) / in_rate_);
        const double fc    = 0.5 * ratio * kCutoff;
        half_ = static_cast<size_t>(std::ceil(kZeroCrossings / (2.0 * fc)));
        taps_ = 2 * half_;

        table_.assign(static_cast<size_t>(kPhases + 1) * taps_, 0.f);
        for (int ph = 0; ph <= kPhases; ++ph) {
            const double frac = static_cast<double>(ph) / kPhases;
            float* row = &table_[static_cast<size_t>(ph) * taps_];
            double sum = 0.0;
            for (size_t j = 0; j < taps_; ++j) {
                // Distance from the output position to tap j's input frame.
                const double d = frac + static_cast<double>(half_) - 1.0 - static_cast<double>(j);
                const double h = kernel(d, fc, static_cast<double>(half_));
                row[j] = static_cast<float>(h);
                sum += h;
            }
            // Unity DC gain for every phase (no level ripple between phases).
            if (sum != 0.0)
                for (size_t j = 0; j < taps_; ++j) row[j] = static_cast<float>(row[j] / sum);
        }

        cap_ = taps_ + max_push_frames + extra_frames + 8;
        buf_.assign(cap_ * 2, 0.f);
        reset();
    }

    // RT-safe. Clears the history (silence) and rewinds the position.
    void reset() {
        std::fill(buf_.begin(), buf_.end(), 0.f);
        // half_-1 frames of leading silence: the first output is centred on
        // the first pushed frame and every tap index stays >= 0.
        count_ = half_ > 0 ? half_ - 1 : 0;
        ipos_  = count_;
        fnum_  = 0;
    }

    bool     bypass() const { return in_rate_ == out_rate_; }
    uint32_t inRate() const { return in_rate_; }
    uint32_t outRate() const { return out_rate_; }
    size_t   halfTaps() const { return half_; }
    size_t   capacity() const { return cap_; }
    size_t   buffered() const { return count_; }

    // RT-safe. Appends interleaved stereo frames (`in` may be null: silence).
    // Returns the frames accepted (fewer only if the buffer is full).
    size_t push(const float* in, size_t frames) {
        const size_t n = std::min(frames, cap_ - count_);
        float* dst = buf_.data() + count_ * 2;
        if (in) std::memcpy(dst, in, n * 2 * sizeof(float));
        else    std::fill(dst, dst + n * 2, 0.f);
        count_ += n;
        return n;
    }

    // RT-safe. Frames pull() can produce from what has been pushed so far.
    size_t outputAvailable() const {
        // Output m needs floor(pos_m) + half_ < count_, pos_m = pos_0 + m*in/out.
        if (count_ < half_ + 1) return 0;
        const uint64_t limit = static_cast<uint64_t>(count_ - half_) * out_q_;  // exclusive
        const uint64_t p0    = static_cast<uint64_t>(ipos_) * out_q_ + fnum_;
        if (p0 >= limit) return 0;
        return static_cast<size_t>((limit - p0 + in_q_ - 1) / in_q_);
    }

    // RT-safe. Writes up to `max_frames` interleaved stereo frames; returns
    // the number written.
    size_t pull(float* out, size_t max_frames) {
        size_t produced = 0;
        const float* tbl = table_.data();
        while (produced < max_frames && ipos_ + half_ < count_) {
            const double pos   = static_cast<double>(fnum_) / out_q_ * kPhases;
            const size_t ph    = std::min(static_cast<size_t>(pos), static_cast<size_t>(kPhases - 1));
            const float  a     = static_cast<float>(pos - static_cast<double>(ph));
            const float* r0    = tbl + ph * taps_;
            const float* r1    = r0 + taps_;
            const float* x     = buf_.data() + (ipos_ + 1 - half_) * 2;
            float l = 0.f, r = 0.f;
            for (size_t j = 0; j < taps_; ++j) {
                const float c = r0[j] + a * (r1[j] - r0[j]);
                l += c * x[2 * j];
                r += c * x[2 * j + 1];
            }
            out[produced * 2]     = l;
            out[produced * 2 + 1] = r;
            ++produced;

            fnum_ += in_q_;
            ipos_ += fnum_ / out_q_;
            fnum_ %= out_q_;
        }
        compact();
        return produced;
    }

private:
    static double kernel(double d, double fc, double half) {
        const double t = d / half;
        if (t <= -1.0 || t >= 1.0) return 0.0;
        const double x    = 2.0 * fc * d;
        const double sinc = (x == 0.0) ? 1.0 : std::sin(kPi * x) / (kPi * x);
        const double win  = 0.42 + 0.5 * std::cos(kPi * t) + 0.08 * std::cos(2.0 * kPi * t);
        return 2.0 * fc * sinc * win;
    }

    // Drops frames no future output can reach (below ipos_ - half_ + 1).
    void compact() {
        const size_t keep_from = ipos_ + 1 >= half_ ? ipos_ + 1 - half_ : 0;
        const size_t drop = std::min(keep_from, count_);
        if (drop == 0) return;
        std::memmove(buf_.data(), buf_.data() + drop * 2, (count_ - drop) * 2 * sizeof(float));
        count_ -= drop;
        ipos_  -= drop;
    }

    uint32_t in_rate_{48000}, out_rate_{48000};
    uint32_t in_q_{1}, out_q_{1};
    size_t   half_{0}, taps_{0};
    std::vector<float> table_;
    std::vector<float> buf_;
    size_t   cap_{0};
    size_t   count_{0};  // frames in buf_
    size_t   ipos_{0};   // integer read position (frame index in buf_)
    uint32_t fnum_{0};   // fractional read position, in 1/out_q_ frames
};

}  // namespace daisy_emu
