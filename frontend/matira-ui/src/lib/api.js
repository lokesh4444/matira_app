import axios from 'axios'

export const http = axios.create({
  baseURL: '',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
})

http.interceptors.response.use(
  res => res.data,
  err => {
    const msg = err.response?.data?.detail || err.message || 'Something went wrong'
    return Promise.reject(new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)))
  }
)

// Products (catalog only — no costs)
export const productsApi = {
  list: () => http.get('/api/products/'),
  create: (data) => http.post('/api/products/', data),
  update: (id, data) => http.put(`/api/products/${id}`, data),
  remove: (id) => http.delete(`/api/products/${id}`),
}

// Purchases (raw material buying + sell price + inventory)
export const purchasesApi = {
  listAll: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/purchases/${q ? '?' + q : ''}`)
  },
  list: (productName, params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/purchases/${encodeURIComponent(productName)}${q ? '?' + q : ''}`)
  },
  inventory: (productName) => http.get(`/api/purchases/${encodeURIComponent(productName)}/inventory`),
  create: (data) => http.post('/api/purchases/', data),
  update: (productName, id, data) => http.put(`/api/purchases/${encodeURIComponent(productName)}/${id}`, data),
  remove: (productName, id) => http.delete(`/api/purchases/${encodeURIComponent(productName)}/${id}`),
}

// Packaging
export const packagingApi = {
  listAll: () => http.get('/api/packaging/all'),
  list: (productName) => http.get(`/api/packaging/${encodeURIComponent(productName)}`),
  calculate: (data) => http.post('/api/packaging/calculate', data),
  create: (data) => http.post('/api/packaging/', data),
  update: (productName, id, data) => http.put(`/api/packaging/${encodeURIComponent(productName)}/${id}`, data),
  remove: (productName, id) => http.delete(`/api/packaging/${encodeURIComponent(productName)}/${id}`),
  options: () => http.get('/api/packaging/options'),
}

// Sales
export const salesApi = {
  listAll: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/sales/${q ? '?' + q : ''}`)
  },
  list: (productName, params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/sales/${encodeURIComponent(productName)}${q ? '?' + q : ''}`)
  },
  create: (data) => http.post('/api/sales/', data),
  update: (productName, id, data) => http.put(`/api/sales/${encodeURIComponent(productName)}/${id}`, data),
  markPaid: (productName, id) => http.patch(`/api/sales/${encodeURIComponent(productName)}/${id}/mark-paid`),
  remove: (productName, id) => http.delete(`/api/sales/${encodeURIComponent(productName)}/${id}`),
}

// Gifting
export const giftingApi = {
  listAll: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/gifting/${q ? '?' + q : ''}`)
  },
  list: (productName, params = {}) => {
    const q = new URLSearchParams(params).toString()
    return http.get(`/api/gifting/${encodeURIComponent(productName)}${q ? '?' + q : ''}`)
  },
  create: (data) => http.post('/api/gifting/', data),
  update: (productName, id, data) => http.put(`/api/gifting/${encodeURIComponent(productName)}/${id}`, data),
  remove: (productName, id) => http.delete(`/api/gifting/${encodeURIComponent(productName)}/${id}`),
}

// Dashboard
export const dashboardApi = {
  kpis: (month) => http.get(`/api/dashboard/kpis${month ? '?month=' + month : ''}`),
  revenueByMonth: () => http.get('/api/dashboard/revenue-by-month'),
  revenueByProduct: () => http.get('/api/dashboard/revenue-by-product'),
  topCustomers: () => http.get('/api/dashboard/top-customers'),
  paymentStatus: () => http.get('/api/dashboard/payment-status'),
  marketPrices: () => http.get('/api/dashboard/market-prices'),
}
