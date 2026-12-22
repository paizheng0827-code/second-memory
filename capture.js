const box = document.querySelector('#selection');
let start = null;
document.addEventListener('pointerdown', event => { if (event.button !== 0) return; start = { x: event.clientX, y: event.clientY }; box.hidden = false; });
document.addEventListener('pointermove', event => { if (!start) return; const x = Math.min(start.x, event.clientX), y = Math.min(start.y, event.clientY); Object.assign(box.style, { left: `${x}px`, top: `${y}px`, width: `${Math.abs(event.clientX - start.x)}px`, height: `${Math.abs(event.clientY - start.y)}px` }); });
document.addEventListener('pointerup', event => { if (!start) return; const rect = { x: Math.min(start.x, event.clientX), y: Math.min(start.y, event.clientY), width: Math.abs(event.clientX - start.x), height: Math.abs(event.clientY - start.y) }; start = null; if (rect.width < 6 || rect.height < 6) { box.hidden = true; return; } window.desktop.selectCapture(rect); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') window.desktop.cancelCapture(); });
