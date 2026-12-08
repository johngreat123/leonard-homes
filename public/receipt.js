/* Receipt page: "Print or save as PDF" button (inline scripts are blocked by the CSP). */
document.getElementById('print')?.addEventListener('click', () => window.print());
