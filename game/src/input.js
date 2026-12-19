// Keyboard and mouse, both real. Keys give crisp steps; the mouse
// steers by where it sits from the centre of the glass, and dragging
// does the same for pilots who would rather hold the stick.

export function createInput(canvas) {
  const keys = new Set();
  const presses = [];
  const mouse = { x: 0, y: 0, seen: false, down: false, lastMove: -10 };

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      event.preventDefault();
    }
    if (!keys.has(key)) presses.push(key);
    keys.add(key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());

  function noteMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    mouse.seen = true;
    mouse.lastMove = performance.now() / 1000;
  }
  canvas.addEventListener("mousemove", noteMouse);
  canvas.addEventListener("mousedown", (event) => {
    mouse.down = true;
    noteMouse(event);
    presses.push("click");
  });
  window.addEventListener("mouseup", () => { mouse.down = false; });
  canvas.addEventListener("touchstart", (event) => {
    presses.push("click");
    if (event.touches[0]) noteMouse(event.touches[0]);
  }, { passive: true });
  canvas.addEventListener("touchmove", (event) => {
    if (event.touches[0]) noteMouse(event.touches[0]);
  }, { passive: true });

  function held(...names) {
    return names.some((name) => keys.has(name));
  }

  // The merged wish for this step: -1..1 pitch and bank, throttle rate.
  function controls(nowSeconds) {
    let pitch = 0;
    let bank = 0;
    if (held("arrowup")) pitch += 1;
    if (held("arrowdown")) pitch -= 1;
    if (held("a", "arrowleft")) bank -= 1;
    if (held("d", "arrowright")) bank += 1;
    const mouseFresh = mouse.seen && (mouse.down || nowSeconds - mouse.lastMove < 2.6);
    if (mouseFresh && pitch === 0 && bank === 0) {
      const dead = 0.12;
      if (Math.abs(mouse.x) > dead) bank = Math.max(-1, Math.min(1, mouse.x * 1.5));
      if (Math.abs(mouse.y) > dead) pitch = Math.max(-1, Math.min(1, -mouse.y * 1.4));
    }
    let throttle = 0;
    if (held("w", "shift")) throttle += 1;
    if (held("s", "control")) throttle -= 1;
    return { pitch, bank, throttle, boost: held(" ") };
  }

  function takePresses() {
    return presses.splice(0, presses.length);
  }

  return { controls, takePresses, mouse };
}
