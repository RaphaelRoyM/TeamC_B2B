import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './pages/Layout'
import { StoreProvider } from './pages/Store'
import { AuthProvider, RequireRole } from './lib/auth'
import HomePage from './pages/HomePage'
import ProductListPage from './pages/ProductListPage'
import ProductDetailPage from './pages/ProductDetailPage'
import EnquiryPage from './pages/EnquiryPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProfilePage from './pages/ProfilePage'
import AdminLayout from './pages/AdminLayout'
import AdminDashboardPage from './pages/AdminDashboardPage'
import AdminProductsPage from './pages/AdminProductsPage'
import AdminAddProductPage from './pages/AdminAddProductPage'
import AdminDealersPage from './pages/AdminDealersPage'
import AdminInboxPage from './pages/AdminInboxPage'

export default function App() {
  return (
    <AuthProvider>
      <StoreProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<ProductListPage />} />
              <Route path="/product/:sku" element={<ProductDetailPage />} />
              <Route path="/enquiry" element={<RequireRole roles={['dealer', 'staff', 'admin']}><EnquiryPage /></RequireRole>} />
              <Route path="/profile" element={<RequireRole roles={['dealer', 'staff', 'admin']}><ProfilePage /></RequireRole>} />
            </Route>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route path="/admin" element={<RequireRole roles={['admin', 'staff']}><AdminLayout /></RequireRole>}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="products/new" element={<AdminAddProductPage />} />
              <Route path="dealers" element={<AdminDealersPage />} />
              <Route path="enquiries" element={<AdminInboxPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </StoreProvider>
    </AuthProvider>
  )
}