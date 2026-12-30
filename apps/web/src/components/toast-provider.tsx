"use client";

import { ToastContainer, type Theme } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

interface ToastProviderProps {
  theme?: Theme;
}

export function ToastProvider({ theme = "dark" }: ToastProviderProps) {
  return (
    <ToastContainer
      position="top-right"
      autoClose={4000}
      hideProgressBar={false}
      newestOnTop
      closeOnClick
      rtl={false}
      pauseOnFocusLoss
      draggable
      pauseOnHover
      theme={theme}
    />
  );
}
