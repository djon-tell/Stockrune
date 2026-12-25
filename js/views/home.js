export const title = 'Home';

export function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Home</h1>
    </header>
    <section class="card placeholder">
      <p>Your inventory will appear here.</p>
      <p class="muted">Search, group filters and the item list arrive in a later milestone.</p>
    </section>`;
}
