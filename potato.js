/* Potato mascot in the chat bubble. Moods: idle, excited, happy, thinking, idea.
   window.potato.set(mood) switches the face; blinking and looking around run by themselves. */
{
const fab = document.getElementById('ai-fab');
const eyes = fab && fab.querySelector('.pt-eyes');
const pupils = fab && fab.querySelectorAll('.pt-pupil');
const still = matchMedia('(prefers-reduced-motion: reduce)');
let mood = 'idle', ideaTimer = 0, excitedTimer = 0;

function look(x, y) {
  if (!pupils) return;
  pupils.forEach((p) => p.setAttribute('transform', `translate(${x} ${y})`));
}
function blink() {
  if (!eyes || still.matches) return;
  eyes.classList.add('pt-blink');
  setTimeout(() => eyes.classList.remove('pt-blink'), 140);
}
// blink every few seconds; sometimes a double blink
(function blinkLoop() {
  setTimeout(() => { blink(); if (Math.random() < 0.25) setTimeout(blink, 260); blinkLoop(); }, 2400 + Math.random() * 3200);
})();
// glance around when nothing is going on
(function lookLoop() {
  setTimeout(() => {
    if (!still.matches && (mood === 'idle' || mood === 'happy')) {
      const spots = [[0, 0], [0, 0], [-1.6, 0.4], [1.6, 0.4], [0.8, -1], [-0.8, -1]];
      const [x, y] = spots[Math.floor(Math.random() * spots.length)];
      look(x, y);
    }
    lookLoop();
  }, 1800 + Math.random() * 2200);
})();

function set(next) {
  if (!fab) return;
  clearTimeout(excitedTimer);
  if (next !== 'idea') clearTimeout(ideaTimer);
  mood = next;
  fab.dataset.mood = next;
  if (next === 'thinking') look(1.4, -1.4);          // eyes up and to the side
  else if (next === 'excited' || next === 'idea') look(0, -0.4);
  else look(0, 0);
  if (next === 'excited') excitedTimer = setTimeout(() => { if (mood === 'excited') set('happy'); }, 1800);
}
function idea() {
  set('idea');
  ideaTimer = setTimeout(() => { if (mood === 'idea') set(fab.getAttribute('aria-expanded') === 'true' ? 'happy' : 'idle'); }, 4000);
}
window.potato = {set, idea, get mood() { return mood; }};
set('idle');
}
