export const title = 'Add item';

export function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Add item</h1>
    </header>
    <section class="card placeholder">
      <p>The Add Item flow will live here.</p>
      <p class="muted">Manual entry, barcode scanning and photo upload arrive in a later milestone.</p>
    </section>`;
}
