export const title = 'Restock';

export function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Restock</h1>
    </header>
    <section class="card placeholder">
      <p>Your restock list is empty.</p>
      <p class="muted">The shopping list and "Mark Bought" arrive in a later milestone.</p>
    </section>`;
}
