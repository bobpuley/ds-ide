/// <reference lib="dom" />
// The TCA9534's card in the Controls Editor (FR-DEV-57, mockup
// docs/mockups/m106-tca9534.html variant A): eight cells, an input pin as a
// virtual button and an output pin as a virtual LED. It is a bus peripheral,
// not a control in the controls block, so it is drawn over whichever canvas
// is active, after that canvas has rendered.
import type { ControlsWebviewMessage } from '../messages';
import type { ExpanderCardConfig } from '../scope-panel';
import { accentVar } from '../../devices/registry';
import { formatAddress } from '../../devices/attachment';
import { cascadePositions } from './layout-helpers';
import { makeDraggable } from './drag';
import { expanderCells, expanderCellsHtml } from './device-widget';

/** The card's id in the DOM and in controllers.yaml's `expanders:` section. */
export const EXPANDER_CARD_ID = 'tca9534';

export interface ExpanderCard {
  /** Draws the card, or none; call after the active canvas has rendered. */
  render(cfg: ExpanderCardConfig | undefined): void;
  setEmulatorRunning(running: boolean): void;
  /** Remembers an output's level, so a redraw keeps it lit. */
  noteLed(gpioPin: number, lit: boolean): void;
}

export function createExpanderCard(
  vscode: { postMessage(msg: ControlsWebviewMessage): void },
  addDocListener: (event: string, fn: EventListener) => void,
  layoutHooks: { onStart?: () => void; onEnd?: () => void } = {},
): ExpanderCard {
  let running = false;
  const lit = new Set<number>();

  function wireInput(btn: HTMLElement, gpioPin: number): void {
    const set = (pressed: boolean): void => {
      if ((btn.getAttribute('aria-pressed') === 'true') === pressed) return;
      btn.setAttribute('aria-pressed', String(pressed));
      vscode.postMessage({ command: 'button', gpioPin, pressed });
    };
    btn.addEventListener('mousedown', () => set(true));
    btn.addEventListener('mouseup', () => set(false));
    btn.addEventListener('mouseleave', () => set(false));
  }

  return {
    render(cfg): void {
      const area = document.getElementById('canvas-area');
      if (!area) return;
      area.querySelector(`.ctrl-card[data-id="${EXPANDER_CARD_ID}"][data-kind="tca9534"]`)?.remove();
      if (!cfg) return;
      const hint = document.getElementById('canvas-hint');
      if (hint) hint.style.display = 'none';

      const others = area.querySelectorAll('.ctrl-card').length;
      const pos = cfg.pos ?? cascadePositions(others + 1)[others]!;
      const card = document.createElement('div');
      card.className = 'ctrl-card ds-hc';
      card.dataset['kind'] = 'tca9534';
      card.dataset['id'] = EXPANDER_CARD_ID;
      card.style.setProperty('--accent', accentVar('tca9534'));
      card.style.left = pos[0] + 'px';
      card.style.top = pos[1] + 'px';
      card.innerHTML =
        '<div class="ctrl-handle"><span class="handle-glyph">&#x283F;</span>' +
        '<span class="card-id-label">TCA9534</span>' +
        '<span class="card-pin-label">' + formatAddress(cfg.address) + '</span></div>' +
        '<div class="ctrl-body exp-grid' + (running ? '' : ' body-disabled') + '">' + expanderCellsHtml(cfg) + '</div>';
      for (const cell of expanderCells(cfg)) {
        const node = card.querySelector<HTMLElement>(`[data-pin="${cell.gpioPin}"]`);
        if (!node) continue;
        if (cell.input) wireInput(node, cell.gpioPin);
        else node.classList.toggle('vled-lit', lit.has(cell.gpioPin));
      }
      makeDraggable(card, { pos: [pos[0], pos[1]] }, addDocListener, layoutHooks);
      area.appendChild(card);
    },
    setEmulatorRunning(next): void {
      running = next;
      if (!next) lit.clear();
    },
    noteLed(gpioPin, on): void {
      if (on) lit.add(gpioPin);
      else lit.delete(gpioPin);
    },
  };
}
