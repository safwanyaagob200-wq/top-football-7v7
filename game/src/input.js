// Top Football 7v7 — keyboard and mouse input.
// Keys are tracked as a set of codes; mouse clicks land in a small event
// queue that the match consumes once per frame, so a click is never lost
// between frames and never fires twice.

export const Input = {
  keys: new Set(),
  mouseSX: 0, mouseSY: 0,     // mouse position in screen (canvas) pixels
  mouseWX: 0, mouseWY: 0,     // mouse position in world units (set by main)
  leftDown: false,
  rightDown: false,
  rightHeldT: 0,              // seconds the right button has been held (shot charge)
  clicks: [],                 // queued {type:'pass'|'shootstart'|'shoot'|'click', x, y}
  pressed: new Set(),         // keys that went down this frame (edge-triggered)
};

let canvasRef = null;

export function initInput(canvas) {
  canvasRef = canvas;
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!Input.keys.has(e.code)) Input.pressed.add(e.code);
    Input.keys.add(e.code);
  });
  addEventListener('keyup', (e) => Input.keys.delete(e.code));
  addEventListener('blur', () => { Input.keys.clear(); Input.leftDown = false; Input.rightDown = false; });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    Input.mouseSX = (e.clientX - r.left) * (canvas.width / r.width);
    Input.mouseSY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      Input.leftDown = true;
      Input.clicks.push({ type: 'pass', x: Input.mouseSX, y: Input.mouseSY });
      Input.clicks.push({ type: 'click', x: Input.mouseSX, y: Input.mouseSY });
    } else if (e.button === 2) {
      Input.rightDown = true;
      Input.rightHeldT = 0;
      Input.clicks.push({ type: 'shootstart', x: Input.mouseSX, y: Input.mouseSY });
    }
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) Input.leftDown = false;
    if (e.button === 2 && Input.rightDown) {
      Input.rightDown = false;
      Input.clicks.push({ type: 'shoot', x: Input.mouseSX, y: Input.mouseSY, held: Input.rightHeldT });
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Called once at the end of every frame: ages the charge timer and clears
// the edge-triggered key set.
export function postFrameInput(dt) {
  if (Input.rightDown) Input.rightHeldT += dt;
  Input.pressed.clear();
  Input.clicks.length = 0;
}

export const keyDown = (code) => Input.keys.has(code);
export const keyPressed = (code) => Input.pressed.has(code);
export const canvasEl = () => canvasRef;
