import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useMemo,
} from 'react';
import { useMessages } from './socket';
import { DeviceID } from '../devicetypes';

type DeviceTree = {
  [key in DeviceID]?: number[];
}[];

type DevicesContextType = {
  devices: DeviceTree;
  devicesFlat: [DeviceID, number][];
};

const DevicesContext = createContext<DevicesContextType>({
  devices: [],
  devicesFlat: [],
});

const DevicesProvider = ({
  children,
  sock,
}: {
  children: ReactNode;
  sock?: string;
}) => {
  const [devices, setDevices] = useState<DeviceTree>([]);

  const { messages } = useMessages();

  const tree = useMemo(() => {
    const topic = sock ?? 'microcontroller';
    const feed = messages?.[topic];
    return feed ? feed.find((msg) => msg['type'] == 'tree') : null;
  }, [messages, sock]);

  useEffect(() => {
    if (messages && tree) {
      setDevices(tree['data'] as DeviceTree);
    }
  }, [tree, messages]);

  const devicesFlat = useMemo(
    () =>
      devices.reduce(
        (flat, m) => {
          Object.entries(m).forEach(([id, fqas]) => {
            fqas.forEach((fqa) => {
              flat.push([id as DeviceID, fqa]);
            });
          });
          return flat;
        },
        [] as [DeviceID, number][]
      ),
    [devices]
  );

  const value = useMemo(
    () => ({ devices, devicesFlat }),
    [devices, devicesFlat]
  );

  return (
    <DevicesContext.Provider value={value}>{children}</DevicesContext.Provider>
  );
};

export const useDevices = () => {
  const context = useContext(DevicesContext);
  if (!context) {
    throw new Error('useDevices must be used within a DevicesProvider');
  }
  return context;
};

export default DevicesProvider;
