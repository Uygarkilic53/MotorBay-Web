import {
  toast,
  type Id,
  type ToastContent,
  type ToastOptions,
  type ToastPromiseParams,
} from "react-toastify";

const DEFAULT_AUTO_CLOSE_MS = 4000;

export const notify = {
  success(message: ToastContent, options?: ToastOptions): Id {
    return toast.success(message, {
      autoClose: DEFAULT_AUTO_CLOSE_MS,
      ...options,
    });
  },
  error(message: ToastContent, options?: ToastOptions): Id {
    return toast.error(message, {
      autoClose: DEFAULT_AUTO_CLOSE_MS,
      ...options,
    });
  },
  info(message: ToastContent, options?: ToastOptions): Id {
    return toast.info(message, {
      autoClose: DEFAULT_AUTO_CLOSE_MS,
      ...options,
    });
  },
  warning(message: ToastContent, options?: ToastOptions): Id {
    return toast.warning(message, {
      autoClose: DEFAULT_AUTO_CLOSE_MS,
      ...options,
    });
  },
  promise<TData = unknown, TError = unknown, TPending = unknown>(
    promise: Promise<TData> | (() => Promise<TData>),
    messages: ToastPromiseParams<TData, TError, TPending>,
    options?: ToastOptions<TData>,
  ): Promise<TData> {
    return toast.promise<TData, TError, TPending>(promise, messages, {
      autoClose: DEFAULT_AUTO_CLOSE_MS,
      ...options,
    });
  },
  dismiss(id?: Id): void {
    toast.dismiss(id);
  },
};

export { toast, type Id, type ToastContent, type ToastOptions };
