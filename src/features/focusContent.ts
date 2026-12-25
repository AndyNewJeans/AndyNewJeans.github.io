// Only the active room has a heading target. Keep hash routing untouched.
export function focusContent() {
  const target = document.getElementById('room-heading') ?? document.getElementById('stage-nav')
  target?.focus({ preventScroll: true })
}
