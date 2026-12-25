export const title = 'Status';

export function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Status</h1>
    </header>
    <section class="card placeholder">
      <p>Nothing needs attention.</p>
      <p class="muted">Expired, expiring-soon and low-stock alerts arrive in a later milestone.</p>
    </section>`;
}
