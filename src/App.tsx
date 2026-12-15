import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './pages/Layout'
import { StoreProvider } from './pages/Store'
import HomePage from './pages/HomePage'
import ProductListPage from './pages/ProductListPage'
import ProductDetailPage from './pages/ProductDetailPage'
import EnquiryPage from './pages/EnquiryPage'
import AdminInboxPage from './pages/AdminInboxPage'

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/products" element={<ProductListPage />} />
            <Route path="/product/:sku" element={<ProductDetailPage />} />
            <Route path="/enquiry" element={<EnquiryPage />} />
          </Route>
          <Route path="/admin" element={<AdminInboxPage />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}