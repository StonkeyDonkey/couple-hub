// The Apps Script web app URL (ends in /exec). This is the only thing the
// front end knows about the server; all secrets stay in Script Properties.
// For local testing it can be pointed elsewhere with VITE_API_URL.
export const API_URL: string = import.meta.env.VITE_API_URL ||
  'https://script.google.com/macros/s/AKfycbyJCGsI1XsYtslB_WWYgPbjoNvYQZLykEUzIqu-fGgp_caxrNKga_PpXP4SGfl54w_B_A/exec'
