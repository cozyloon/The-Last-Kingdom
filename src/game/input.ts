import nipplejs from 'nipplejs';

/** Unified desktop (keyboard + mouse) and mobile (nipple.js thumb stick + buttons) input. */
export class Input {
  keys = new Set<string>();
  private pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  attackHeld = false;
  stick = { x: 0, y: 0 };
  wheel = 0;
  readonly touch: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.touch = window.matchMedia('(pointer: coarse)').matches || location.search.includes('touch=1'); // ?touch=1 shows the phone layout and phone graphics on a PC
    document.body.classList.toggle('touch', this.touch);

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code); this.pressed.add(e.code);
      if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.attackHeld = false; });

    canvas.addEventListener('pointermove', (e) => { this.mouseX = e.clientX; this.mouseY = e.clientY; });
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseX = e.clientX; this.mouseY = e.clientY;
      if (e.pointerType === 'mouse' && e.button === 0) this.attackHeld = true;
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this.attackHeld = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

    if (this.touch) this.bindStick();
  }

  private bindStick() {
    // the stick appears under the thumb wherever it lands in the lower-left of the screen
    const zone = document.getElementById('stick')!;
    const pad = nipplejs.create({ zone, mode: 'dynamic', size: 124, fadeTime: 120, color: { front: '#d9b45a', back: 'rgba(255, 255, 255, 0.2)' } });
    const rest = () => { this.stick.x = this.stick.y = 0; zone.classList.remove('on'); };
    pad.on('start', () => zone.classList.add('on'));
    pad.on('move', (e) => {
      // nipple.js reports up as positive; the game's stick uses screen-down as positive
      const v = e.data.vector; const len = Math.hypot(v.x, v.y); const k = len > 1 ? 1 / len : 1;
      this.stick.x = v.x * k; this.stick.y = -v.y * k;
    });
    pad.on('end', rest);
    window.addEventListener('blur', rest);
  }

  /** True once per key press (or per on-screen button tap). */
  consume(code: string) { return this.pressed.delete(code); }
  trigger(code: string) { this.pressed.add(code); }
  endFrame() { this.pressed.clear(); this.wheel = 0; }

  /** Movement intent: x = right, y = up-screen. Length is at most 1. */
  move() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x;
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.stick.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, len: Math.min(1, len) };
  }
}
