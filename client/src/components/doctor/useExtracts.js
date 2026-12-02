import { useCallback, useEffect, useState } from 'react';
import { getErrorMessage, isCanceled } from '../../api';
import { fetchExtracts } from '../../doctorApi';

// Список выписок пациента. Загружается сразу, чтобы на вкладке был виден их счётчик
export default function useExtracts(patientId) {
  const [state, setState] = useState({ items: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchExtracts(patientId, controller.signal)
      .then((items) => setState({ items, error: '' }))
      .catch((error) => {
        if (!isCanceled(error)) setState({ items: null, error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [patientId, attempt]);

  const retry = useCallback(() => {
    setState({ items: null, error: '' });
    setAttempt((n) => n + 1);
  }, []);
  const add = useCallback((item) => setState((prev) => ({ items: [item, ...(prev.items ?? [])], error: '' })), []);

  return { ...state, retry, add };
}
