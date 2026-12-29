// Runs before everything else. When a main piece of the page doesn't arrive (a weak line, or a new version going online this very moment),
// the page opens again by itself, a little later every time and at most four times. The game sets the count back once it is up.
addEventListener('error', function (e) {
  var t = e.target; if (!t || !(t.tagName === 'SCRIPT' || (t.tagName === 'LINK' && t.rel === 'stylesheet'))) return;
  try { var n = Number(sessionStorage.getItem('bb.again') || 0); if (n > 3 || self.bbAgain) return; self.bbAgain = 1; sessionStorage.setItem('bb.again', String(n + 1)); setTimeout(function () { location.reload(); }, [800, 2500, 6000, 10000][n]); } catch (x) { /* private mode */ }
}, true);
