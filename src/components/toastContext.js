import { createContext, useContext } from 'react';

export const ToastContext = createContext(() => {});

// const showToast = useToast(); showToast('Date saved');
export function useToast() {
  return useContext(ToastContext);
}
