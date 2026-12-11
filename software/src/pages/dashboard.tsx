'use client';

import {
  useState,
  type FC,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import Grid from '@mui/material/Grid';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import Insights from '@mui/icons-material/Insights';
import Memory from '@mui/icons-material/Memory';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Chat from '@mui/icons-material/Chat';
import Build from '@mui/icons-material/Build';
import Wifi from '@mui/icons-material/Wifi';
import WifiOff from '@mui/icons-material/WifiOff';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import { Hamburger } from '@/organisms/Hamburger';
import { useSocket } from '@/contexts/socket';
import { useDevices } from '@/contexts/devices';
import { useTelemetry } from '@/contexts/telemetry';
import { useStates } from '@/contexts/states';
import DebugMessageBoard from '@/organisms/board';
import DeviceTree from '@/organisms/tree';
import Pinger from '@/organisms/ping';
import Device from '@/organisms/device';
import TelemetryChart from '@/organisms/telemetrychart';
import MessageDataGrid from '@/organisms/datagrid';
import Descheduler from '@/organisms/descheduler';
import Linker from '@/organisms/unlinker';
import StateTable from '@/organisms/states';
import StatePanel from '@/organisms/state';
import Firmware from '@/organisms/firmware';
import Camera from '@/organisms/camera';
import Scheduler from '@/organisms/scheduler';

// Fail with the exact import name rather than a generic React JSX error.
const dashboardComponents = {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  Grid,
  AppBar,
  Toolbar,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Typography,
  DashboardOutlined,
  Insights,
  Memory,
  CalendarMonth,
  Chat,
  Build,
  Wifi,
  WifiOff,
  SettingsOutlined,
  Hamburger,
  DebugMessageBoard,
  DeviceTree,
  Pinger,
  Device,
  TelemetryChart,
  MessageDataGrid,
  Descheduler,
  Linker,
  StateTable,
  StatePanel,
  Firmware,
  Camera,
  Scheduler,
};
const missingDashboardComponents = Object.entries(dashboardComponents)
  .filter(([, component]) => component == null)
  .map(([name]) => name);
if (missingDashboardComponents.length > 0) {
  throw new Error(
    `PeaPod dashboard: missing component export(s): ${missingDashboardComponents.join(', ')}`
  );
}

const SIDEBAR = 280;
const navigation = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Current readings and controller status',
    icon: DashboardOutlined,
  },
  {
    id: 'telemetry',
    label: 'Telemetry',
    description: 'Explore sensor readings over time',
    icon: Insights,
  },
  {
    id: 'hardware',
    label: 'Hardware',
    description: 'Inspect and control connected devices',
    icon: Memory,
  },
  {
    id: 'automation',
    label: 'Automation',
    description: 'Manage schedules, intervals and linked actions',
    icon: CalendarMonth,
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    description: 'Inspect controller messages and network communication',
    icon: Chat,
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    description: 'Camera access and firmware tools',
    icon: Build,
  },
] as const;
type Page = (typeof navigation)[number]['id'];
type Point = { x: number; y: number };

function humanize(key: string) {
  if (key.toLowerCase() === 'ph') return 'pH';
  if (key.toLowerCase() === 'ec') return 'EC';
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

function formatValue(value: number | boolean | undefined) {
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-CA', { maximumFractionDigits: 2 });
}

function Section({
  title,
  subtitle,
  action,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  action?: ReactNode;
}>) {
  return (
    <Box component="section" sx={{ mb: 3 }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: 1.5 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" fontWeight={700}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function Tile({ children }: PropsWithChildren) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.25,
        borderRadius: 3,
        height: '100%',
        boxSizing: 'border-box',
        minWidth: 0,
        boxShadow: 'none',
      }}
    >
      {children}
    </Paper>
  );
}

function Empty({ children }: PropsWithChildren) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 3,
        borderRadius: 3,
        color: 'text.secondary',
        textAlign: 'center',
      }}
    >
      {children}
    </Paper>
  );
}

function Sparkline({ data }: { data: Point[] }) {
  const theme = useTheme();
  // Space samples evenly and scale their values to the SVG; flat series stay centered.
  const points = data.slice(-40).filter((p) => Number.isFinite(p.y));
  if (points.length < 2) return <Box sx={{ height: 32 }} />;
  const min = Math.min(...points.map((p) => p.y));
  const max = Math.max(...points.map((p) => p.y));
  const line = points
    .map(
      (p, i) =>
        `${(i * 120) / (points.length - 1)},${max === min ? 16 : 29 - (26 * (p.y - min)) / (max - min)}`
    )
    .join(' ');
  return (
    <Box
      component="svg"
      viewBox="0 0 120 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      sx={{ display: 'block', width: '100%', height: 32, mt: 1.5 }}
    >
      <polyline
        points={line}
        fill="none"
        stroke={theme.palette.success.main}
        strokeWidth="1.7"
        vectorEffect="non-scaling-stroke"
      />
    </Box>
  );
}

const Dashboard: FC<PropsWithChildren> = ({ children }) => {
  const theme = useTheme();
  const { connected, sockets } = useSocket();
  const { devicesFlat } = useDevices();
  const { telemetry } = useTelemetry();
  const { states } = useStates();
  // Sections share one route; selecting one also closes the navigation drawer.
  const [page, setPage] = useState<Page>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const current = navigation.find((item) => item.id === page) ?? navigation[0];
  const series = Object.entries(telemetry).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const stateEntries = Object.entries(states).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const go = (id: Page) => {
    setPage(id);
    setDrawerOpen(false);
  };
  const side = (
    <Stack sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 2, py: 2 }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.3}
        sx={{ px: 1, pb: 4 }}
      >
        <Box
          component="img"
          src="/favicon.ico"
          alt="PeaPod logo"
          sx={{ width: 40, height: 40, objectFit: 'contain', flexShrink: 0 }}
        />
        <Box>
          <Typography variant="h6" fontWeight={800} lineHeight={1.1}>
            PeaPodOS
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Growing systems
          </Typography>
        </Box>
      </Stack>
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{ px: 1.5, mb: 1, letterSpacing: 1.5 }}
      >
        Workspace
      </Typography>
      <List disablePadding aria-label="Dashboard sections">
        {navigation.map(({ id, label, icon: Icon }) => (
          <ListItemButton
            key={id}
            selected={page === id}
            aria-current={page === id ? 'page' : undefined}
            onClick={() => go(id)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              py: 1.2,
              '&.Mui-selected': {
                bgcolor: alpha(theme.palette.success.main, 0.13),
                color: 'success.main',
                '&:hover': { bgcolor: alpha(theme.palette.success.main, 0.2) },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 38, color: 'inherit' }}>
              <Icon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary={label}
              slotProps={{
                primary: { fontWeight: page === id ? 700 : 500, fontSize: 14 },
              }}
            />
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ flexGrow: 1 }} />
      <Divider sx={{ my: 2 }} />
      <Stack direction="row" spacing={1} alignItems="center" sx={{ px: 1 }}>
        {connected ? (
          <Wifi color="success" fontSize="small" />
        ) : (
          <WifiOff color="error" fontSize="small" />
        )}
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {connected ? 'Server connected' : 'Server disconnected'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            PeaPod control interface
          </Typography>
        </Box>
      </Stack>
    </Stack>
  );

  return (
    <Box
      sx={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        overflow: 'hidden',
        boxSizing: 'border-box',
        bgcolor:
          theme.palette.mode === 'dark' ? 'background.default' : '#f4f7f5',
        color: 'text.primary',
      }}
    >
      <AppBar
        position="static"
        color="primary"
        elevation={0}
        sx={{ flexShrink: 0, zIndex: theme.zIndex.drawer + 1 }}
      >
        <Toolbar
          disableGutters
          sx={{
            minHeight: '64px !important',
            px: { xs: 1, sm: 2 },
            gap: { xs: 0.75, sm: 1.5 },
          }}
        >
          <Box
            sx={{
              flexShrink: 0,
              '& nav': { p: 0.5 },
              '& button': { display: 'block', p: 0.75 },
            }}
          >
            <Hamburger
              isOpen={drawerOpen}
              onToggle={() => setDrawerOpen((open) => !open)}
            />
          </Box>
          <Box
            component="img"
            src="/favicon.ico"
            alt="PeaPod logo"
            sx={{ width: 32, height: 32, objectFit: 'contain', flexShrink: 0 }}
          />
          <Typography
            variant="h6"
            component="div"
            noWrap
            sx={{
              flex: 1,
              minWidth: 0,
              fontSize: { xs: 17, sm: 20 },
              fontWeight: 700,
            }}
          >
            PeaPod Dashboard
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            icon={connected ? <Wifi /> : <WifiOff />}
            label={connected ? 'Connected' : 'Offline'}
            sx={{
              flexShrink: 0,
              color: 'inherit',
              borderColor: 'currentColor',
              '& .MuiChip-icon': { color: 'inherit' },
            }}
          />
        </Toolbar>
      </AppBar>
      {/* Keep the app bar and its menu button above the temporary drawer. */}
      <Drawer
        variant="persistent"
        anchor="left"
        open={drawerOpen}
        sx={{
          '& .MuiDrawer-paper': {
            width: SIDEBAR,
            maxWidth: '85vw',
            boxSizing: 'border-box',
            bgcolor: 'background.paper',
            top: 64,
            height: 'calc(100% - 64px)',
          },
        }}
      >
        {side}
      </Drawer>
      <Box
        component="main"
        sx={{
          flex: '1 1 0',
          minHeight: 0,
          minWidth: 0,
          width: '100%',
          overflowY: 'auto',
          overflowX: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        <Box
          sx={{
            width: '100%',
            boxSizing: 'border-box',
            maxWidth: 1600,
            mx: 'auto',
            px: { xs: 2, sm: 3, lg: 4 },
            py: { xs: 2.5, md: 3 },
          }}
        >
          <Box sx={{ mb: 3.5 }}>
            <Typography
              component="h1"
              variant="h4"
              fontWeight={800}
              sx={{ letterSpacing: '-0.035em', fontSize: { xs: 28, md: 34 } }}
            >
              {current.label}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75 }}>
              {current.description}
            </Typography>
          </Box>
          {/* Do not show controller controls until the socket is connected. */}
          {!connected ? (
            <Paper
              variant="outlined"
              sx={{ p: 5, borderRadius: 3, textAlign: 'center' }}
            >
              <CircularProgress size={28} sx={{ mb: 2 }} />
              <Typography variant="h6">Waiting for PeaPodOS</Typography>
              <Typography color="text.secondary" variant="body2">
                Controls will appear once the server connection is established.
              </Typography>
            </Paper>
          ) : (
            <>
              {page === 'overview' && (
                <>
                  <Grid container spacing={2} sx={{ mb: 4 }}>
                    {[
                      {
                        label: 'Reported devices',
                        value: devicesFlat.length,
                        icon: Memory,
                      },
                      {
                        label: 'Telemetry channels',
                        value: series.length,
                        icon: Insights,
                      },
                      {
                        label: 'Configuration values',
                        value: stateEntries.length,
                        icon: SettingsOutlined,
                      },
                      {
                        label: 'Message channels',
                        value: sockets.length,
                        icon: Chat,
                      },
                    ].map(({ label, value, icon: Icon }) => (
                      <Grid key={label} size={{ xs: 6, lg: 3 }}>
                        <Tile>
                          <Stack
                            direction="row"
                            alignItems="center"
                            justifyContent="space-between"
                          >
                            <Typography color="text.secondary" variant="body2">
                              {label}
                            </Typography>
                            <Icon color="success" fontSize="small" />
                          </Stack>
                          <Typography
                            variant="h4"
                            fontWeight={750}
                            sx={{ mt: 1.5, fontVariantNumeric: 'tabular-nums' }}
                          >
                            {value}
                          </Typography>
                        </Tile>
                      </Grid>
                    ))}
                  </Grid>
                  <Section
                    title="Latest readings"
                    subtitle="Most recent numeric values received from the controller"
                    action={
                      <Button size="small" onClick={() => go('telemetry')}>
                        View charts
                      </Button>
                    }
                  >
                    {series.length === 0 ? (
                      <Empty>No numeric telemetry received yet.</Empty>
                    ) : (
                      <Grid container spacing={2}>
                        {series.map(([key, data]) => (
                          <Grid key={key} size={{ xs: 6, md: 4, xl: 3 }}>
                            <Tile>
                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{ overflowWrap: 'anywhere' }}
                              >
                                {humanize(key)}
                              </Typography>
                              <Typography
                                variant="h4"
                                fontWeight={750}
                                sx={{
                                  mt: 1,
                                  fontVariantNumeric: 'tabular-nums',
                                  overflowWrap: 'anywhere',
                                }}
                              >
                                {formatValue(data[data.length - 1]?.y)}
                              </Typography>
                              <Sparkline data={data} />
                            </Tile>
                          </Grid>
                        ))}
                      </Grid>
                    )}
                  </Section>
                  <Section
                    title="Controller configuration"
                    subtitle="Last reported values; not a guarantee of physical actuator state"
                    action={
                      <Button size="small" onClick={() => go('hardware')}>
                        Device controls
                      </Button>
                    }
                  >
                    {stateEntries.length === 0 ? (
                      <Empty>No configuration values received yet.</Empty>
                    ) : (
                      <Paper
                        variant="outlined"
                        sx={{ borderRadius: 3, overflow: 'hidden' }}
                      >
                        {stateEntries.map(([key, value], i) => (
                          <Box key={key}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              justifyContent="space-between"
                              spacing={2}
                              sx={{ px: 2.5, py: 1.3 }}
                            >
                              <Typography
                                variant="body2"
                                sx={{ overflowWrap: 'anywhere' }}
                              >
                                {humanize(key)}
                              </Typography>
                              {typeof value === 'boolean' ? (
                                <Chip
                                  size="small"
                                  label={formatValue(value)}
                                  variant="outlined"
                                />
                              ) : (
                                <Typography fontWeight={600}>
                                  {formatValue(value)}
                                </Typography>
                              )}
                            </Stack>
                            {i < stateEntries.length - 1 && <Divider />}
                          </Box>
                        ))}
                      </Paper>
                    )}
                  </Section>
                </>
              )}
              {page === 'telemetry' && (
                <Section
                  title="Sensor history"
                  subtitle="Showing up to the most recent 300 samples per channel for readability."
                >
                  {series.length === 0 ? (
                    <Empty>Waiting for numeric telemetry.</Empty>
                  ) : (
                    <Grid container spacing={2}>
                      {series.map(([key, data]) => (
                        <Grid
                          key={key}
                          size={{ xs: 12, lg: 6 }}
                          sx={{ minWidth: 0 }}
                        >
                          {/* Limit chart rendering without truncating stored telemetry. */}
                          <TelemetryChart
                            label={humanize(key)}
                            data={data.slice(-300)}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Section>
              )}
              {page === 'hardware' && (
                <>
                  <Section
                    title="Device controls"
                    subtitle="Commands here are sent to the connected controller."
                  >
                    <Alert severity="info" sx={{ mb: 2 }}>
                      When connected to physical hardware, device controls can
                      operate real equipment.
                    </Alert>
                    {devicesFlat.length === 0 ? (
                      <Empty>No devices reported.</Empty>
                    ) : (
                      <Grid container spacing={2}>
                        {devicesFlat.map(([deviceId, fqa]) => (
                          <Grid
                            key={`${deviceId}-${fqa}`}
                            size={{ xs: 12, lg: 6 }}
                            sx={{ minWidth: 0 }}
                          >
                            <Device deviceId={deviceId} fqa={fqa} />
                          </Grid>
                        ))}
                      </Grid>
                    )}
                  </Section>
                  <Section title="Modules and configuration">
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
                        <DeviceTree />
                      </Grid>
                      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
                        <StateTable />
                      </Grid>
                      {stateEntries.map(([key, value]) => (
                        <Grid key={key} size={{ xs: 12, lg: 6 }}>
                          <StatePanel label={key} value={value} />
                        </Grid>
                      ))}
                    </Grid>
                  </Section>
                </>
              )}
              {page === 'automation' && (
                <>
                  <Section
                    title="Scheduler"
                    subtitle="Manage scheduled controller activity"
                  >
                    <Box sx={{ minWidth: 0, overflowX: 'auto' }}>
                      <Scheduler />
                    </Box>
                  </Section>
                  <Section title="Automation tools">
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
                        <Descheduler />
                      </Grid>
                      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
                        <Linker />
                      </Grid>
                    </Grid>
                  </Section>
                </>
              )}
              {page === 'diagnostics' && (
                <>
                  <Section title="Controller communication">
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 12, lg: 6 }}>
                        <Pinger />
                      </Grid>
                      <Grid size={{ xs: 12, lg: 6 }}>
                        <DeviceTree />
                      </Grid>
                    </Grid>
                  </Section>
                  <Section title="I2CIP message history">
                    <Box sx={{ minWidth: 0, overflowX: 'auto' }}>
                      <MessageDataGrid socket="microcontroller" />
                    </Box>
                  </Section>
                  <Section
                    title="Raw message boards"
                    subtitle="Inspect individual message channels and send serial commands."
                  >
                    <Grid container spacing={2}>
                      {sockets.map((s) => (
                        <Grid
                          key={s}
                          size={{
                            xs: 12,
                            lg: s === 'microcontroller' ? 12 : 6,
                          }}
                          sx={{ minWidth: 0 }}
                        >
                          {/* Only the controller channel accepts serial commands. */}
                          <DebugMessageBoard
                            socket={s}
                            enableSerialInput={s === 'microcontroller'}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  </Section>
                </>
              )}
              {page === 'maintenance' && (
                <>
                  <Section title="Camera">
                    <Box sx={{ maxWidth: 850 }}>
                      <Camera />
                    </Box>
                  </Section>
                  <Section
                    title="Firmware"
                    subtitle="Microcontroller update tools"
                  >
                    <Alert severity="warning" sx={{ mb: 2 }}>
                      Firmware updates can interrupt controller operation.
                      Verify that the system is safe before proceeding.
                    </Alert>
                    <Firmware />
                  </Section>
                </>
              )}
              {children}
            </>
          )}
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: 'block',
              mt: 5,
              pt: 2,
              borderTop: 1,
              borderColor: 'divider',
            }}
          >
            PeaPodOS · Controller workspace
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

export default Dashboard;
