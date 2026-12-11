/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  PropsWithChildren,
  FC,
  useMemo,
} from 'react';
import { io, Socket } from 'socket.io-client';

const SOCKET_MESSAGES_MAX = 1000;

export type SocketContextType = {
  connected: boolean;
  socket: Socket | null;
  sockets: string[]; // List of connected sockets

  stopSocket: () => void;
  startSocket: () => void;
};

export type SocketMessages = { [key: string]: any[] };

const SocketContext = createContext<SocketContextType>({
  connected: false,
  socket: null,
  sockets: [],

  stopSocket: () => {},
  startSocket: () => {},
});

const MessagesContext = createContext<{
  messages: SocketMessages;
  latestTimestamp: number;
}>({ messages: {}, latestTimestamp: 0 });

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a DebugSocketProvider');
  }
  return context;
};

export const useMessages = () => {
  return useContext(MessagesContext);
};

// const socket = io({ autoConnect: false });
const socket = io();

const DebugSocketProvider: FC<PropsWithChildren> = ({ children }) => {
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [sockets, setSockets] = useState<{ [key: string]: boolean }>({});
  const [messages, setMessages] = useState<{ [key: string]: any[] }>({});
  const [enabled, setEnabled] = useState(true);
  const [latestTimestamp, setLatestTimestamp] = useState(0);

  // const clearMessages = (label: string) => {
  //   setMessages((prev) => {
  //     const updatedMessages = { ...prev, [label]: [] };
  //     return updatedMessages;
  //   });
  // };

  useEffect(() => {
    const addMessage = (label: string, msg: any) => {
      setMessages((prev) => {
        // console.log(prev);
        if (label === 'microcontroller' && msg.timestamp) {
          setLatestTimestamp(msg.timestamp);
        }
        return {
          ...prev,
          [label]: [msg, ...(prev[label] ?? [])].slice(0, SOCKET_MESSAGES_MAX),
        };
      });
    };

    function onJson(socketMsg: any) {
      // Subsocket handling
      if (typeof socketMsg['_socket'] === 'string') {
        setSockets((prev) => {
          if (prev[socketMsg['_socket']]) {
            return prev;
          }

          console.log(`New Socket: ${socketMsg['_socket']}`);
          return { ...prev, [socketMsg['_socket']]: true };
        });
      }
      addMessage('server', socketMsg);
    }

    const onConnect = () => {
      console.log(`Socket Connected: ${socket.id}`);
      setIsConnected(true);
      // socket.on('json', onJson);
    };
    const onDisconnect = (rsn: string) => {
      console.log(`Socket Disconnected: ${rsn}`);
      setIsConnected(false);
      // socket.off('json', onJson);
      // setSockets({});
      // setMessages({});
    };

    const subscribe = () => {
      setIsConnected(socket.connected);

      socket.on('connect', onConnect);
      socket.on('disconnect', onDisconnect);
      socket.on('json', onJson);
      Object.entries(sockets).forEach((s) => {
        if (s[1]) {
          socket.on(s[0], (msg: any) => {
            addMessage(s[0], msg);
          });
        }
      });
    };

    if (enabled) subscribe();

    const unsubscribe = () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('json', onJson);
      Object.keys(sockets).forEach((s) => socket.removeAllListeners(s));
    };

    return unsubscribe;
    // }, []);
  }, [sockets, enabled]);

  const socketValue = useMemo<SocketContextType>(() => {
    const listSockets = (): string[] =>
      Object.entries(sockets).reduce((arr, s) => {
        if (s[1]) {
          arr.push(s[0]);
        }
        return arr;
      }, [] as string[]);

    return {
      connected: isConnected,
      socket: isConnected ? socket : null,
      sockets: isConnected ? listSockets() : [],

      stopSocket: () => {
        console.log('Stopping Socket');
        setEnabled(false);
      },
      startSocket: () => {
        console.log('Starting Socket');
        setEnabled(true);
      },
    };
  }, [isConnected, sockets]);

  return (
    <MessagesContext.Provider value={{ messages, latestTimestamp }}>
      <SocketContext.Provider value={socketValue}>
        {children}
      </SocketContext.Provider>
    </MessagesContext.Provider>
  );
};

export default DebugSocketProvider;
