import { useEffect, useState } from 'react';
import { office } from '../api/office';

export default function useRecords(path, loader = office) {
  const [result, setResult] = useState({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loader(path, signal).then(data => {
      if (!signal.aborted) setResult({ path, data });
    }).catch(error => {
      if (!signal.aborted) setResult({ path, error: error.message });
    });
    return () => controller.abort();
  }, [path, loader, revision]);
  return {
    ...(result.path === path ? result : {}),
    retry() { setResult({}); setRevision(n => n + 1); },
  };
}
