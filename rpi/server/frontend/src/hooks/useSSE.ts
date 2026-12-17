import { useEffect, useRef, useState } from 'preact/hooks';

interface UseSSEOptions<T> {
  url: string;
  onMessage?: (data: T) => void;
}

/** Subscribes to a server-sent event stream. EventSource reconnects by itself after an error. */
export function useSSE<T>({ url, onMessage }: UseSSEOptions<T>) {
  const [isConnected, setIsConnected] = useState(false);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    const source = new EventSource(url);
    source.onopen = () => setIsConnected(true);
    source.onerror = () => setIsConnected(false);
    source.onmessage = (event: MessageEvent<string>) => {
      let data: T;
      try {
        data = JSON.parse(event.data) as T;
      } catch {
        return;
      }
      onMessageRef.current?.(data);
    };
    return () => {
      source.close();
      setIsConnected(false);
    };
  }, [url]);

  return { isConnected };
}
