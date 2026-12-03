/* Legacy browser helper retained for compatibility. Product data must come from the server API. */
window.MINHDUC_API = Object.freeze({
  async request(path, options = {}) {
    const token = localStorage.getItem("md_wallet_token") || "";
    const response = await fetch(`/api${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Yêu cầu không thành công");
    return data;
  },
  getProducts() { return this.request("/products"); }
});
