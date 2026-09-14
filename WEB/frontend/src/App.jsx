import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Navbar from './components/layout/Navbar';
import HomePage from './pages/HomePage';
import CategoryPage from './pages/CategoryPage';
import ProductsPage from './pages/ProductsPage';
import ProductDetailsPage from './pages/ProductDetailsPage';
import CartPage from './pages/CartPage';
import HelpPage from './pages/HelpPage';
import ProfilePage from './pages/ProfilePage';
import TopRatedPage from './pages/TopRatedPage';
import ComparisonPage from './pages/ComparisonPage';
import Footer from './components/layout/Footer';
import AuthModal from './components/auth/AuthModal';
import { AuthProvider } from './context/AuthContext';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-transparent transition-colors duration-300">
          <Toaster position="top-right" />
          <AuthModal />

          <Navbar />
          <div className="flex-grow">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/category/:categoryId" element={<CategoryPage />} />
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/product/:category/:subcategory/:productId" element={<ProductDetailsPage />} />
              <Route path="/product/:productId" element={<ProductDetailsPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/top-rated" element={<TopRatedPage />} />
              <Route path="/compare" element={<ComparisonPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
