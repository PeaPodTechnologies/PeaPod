import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
} from 'react';
import { useMessages } from './socket';

type TelemetryType = {
  [key: string]: {
    x: number;
    y: number;
  }[];
};

type TelemetryContextType = {
  telemetry: TelemetryType;
};

const TelemetryContext = createContext<TelemetryContextType>({
  telemetry: {},
});

const TelemetryProvider = ({
  children,
  sock,
}: {
  children: ReactNode;
  sock: string;
}) => {
  const [telemetry, setTelemetry] = useState<TelemetryType>({});

  const { messages } = useMessages();

  const feed = messages[sock];

  // TODO: This is insanely inefficient, fix this later - Maybe move to socket context?
  useEffect(() => {
    console.count('Telemetry effect');
    if (feed) {
      const nextTelemetry = feed
        .filter(
          (msg) =>
            msg['type'] === 'telemetry' &&
            msg['data'] &&
            Object.values(msg['data']).every(
              (datum) => typeof datum === 'number'
            )
        )
        .reduce((acc, _msg) => {
          const msg = _msg as {
            timestamp: number;
            data: { [key: string]: number };
          };
          Object.entries(msg['data']).forEach(([key, value]) => {
            if (!acc[key]) {
              acc[key] = [];
            }
            acc[key].push({
              y: value,
              x: msg['timestamp'] || Date.now(),
            });
          });
          return acc;
        }, {} as TelemetryType) as TelemetryType;
      setTelemetry((previous) => {
        if (
          Object.keys(previous).length === Object.keys(nextTelemetry).length &&
          Object.keys(previous).every(
            (key) =>
              Object.prototype.hasOwnProperty.call(nextTelemetry, key) &&
              previous[key].length === nextTelemetry[key].length &&
              previous[key].every(
                (point, index) =>
                  Object.is(point.x, nextTelemetry[key][index].x) &&
                  Object.is(point.y, nextTelemetry[key][index].y)
              )
          )
        ) {
          return previous;
        }
        return nextTelemetry;
      });
    }
  }, [feed, sock]);

  return (
    <TelemetryContext.Provider value={{ telemetry }}>
      {children}
    </TelemetryContext.Provider>
  );
};

export const useTelemetry = () => {
  const context = useContext(TelemetryContext);
  if (!context) {
    throw new Error('useTelemetry must be used within a TelemetryProvider');
  }
  return context;
};

export default TelemetryProvider;
