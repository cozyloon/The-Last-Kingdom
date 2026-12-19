/** Unified desktop (keyboard + mouse) and mobile (virtual stick + buttons) input. */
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
    this.touch = window.matchMedia('(pointer: coarse)').matches;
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

    this.bindStick();
  }

  private bindStick() {
    const zone = document.getElementById('stick')!; const knob = document.getElementById('knob')!;
    let id = -1;
    const move = (e: PointerEvent) => {
      const r = zone.getBoundingClientRect(); const half = r.width / 2;
      let x = (e.clientX - r.left - half) / half; let y = (e.clientY - r.top - half) / half;
      const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
      this.stick.x = x; this.stick.y = y;
      knob.style.transform = `translate(${x * half * 0.6}px, ${y * half * 0.6}px)`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1; this.stick.x = this.stick.y = 0; knob.style.transform = '';
    };
    zone.addEventListener('pointerdown', (e) => { id = e.pointerId; zone.setPointerCapture(id); move(e); e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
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
