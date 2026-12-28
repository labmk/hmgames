/* Enhancement of the shelf; it works with it off. A tile shows this browser's best score (static/shell.js
 * keeps it). Read again on pageshow, because Back from a game restores the shelf as it was before the game.
 */
document.addEventListener('touchstart', function () {}, { passive: true });   // makes :active apply on iOS
window.addEventListener('pageshow', function () {
  document.querySelectorAll('[data-best]').forEach(function (el) {
    var best = null;
    try { best = localStorage.getItem(document.body.dataset.app + '.best.' + el.dataset.best); } catch (e) { /* none */ }
    el.textContent = best ? el.dataset.label + ' ' + best : '';
  });
});
