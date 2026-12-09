import { Paper, Typography, Box } from '@mui/material';
import {
  GridColDef,
  GridRowsProp,
  DataGrid,
  GridColumnResizeParams,
} from '@mui/x-data-grid';
import { FC, useState } from 'react';
import { useMessages } from '../contexts/socket';

const DEBUGJSON_NUM_DATA_OPTIONS = [5, 10, 25, 50];

type MessageDataGridProps = {
  socket: string;
};

const MessageDataGrid: FC<MessageDataGridProps> = ({ socket }) => {
  const { messages } = useMessages();
  const [columnWidths, setColumnWidths] = useState({
    timestamp: 180,
    type: 150,
    data: 400,
    msg: 300,
  });

  const columns: GridColDef[] = [
    {
      field: 'timestamp',
      headerName: 'Timestamp',
      width: columnWidths.timestamp,
    },
    { field: 'type', headerName: 'Type', width: columnWidths.type },
    { field: 'data', headerName: 'Data', width: columnWidths.data },
    // { field: 'msg', headerName: 'Message', width: columnWidths.msg },
  ];

  const rows: GridRowsProp = messages[socket]
    ?.filter((message) => message['type'] !== 'heartbeat')
    .map((message, id) => ({
      id,
      timestamp: message['timestamp'],
      type: message['type'],
      // msg: message['msg'],
      data: JSON.stringify({
        ...message,
        timestamp: undefined,
        type: undefined,
        msg: undefined,
      }),
    }));

  return (
    <Paper
      elevation={3}
      square={false}
      sx={{
        padding: 2,
        minWidth: 0,
      }}
    >
      <Typography variant="h6" gutterBottom>
        I2CIP Messages for Socket: {socket}
      </Typography>

      <Box sx={{ height: 500, width: '100%' }}>
        <DataGrid
          rows={rows}
          columns={columns}
          initialState={{
            pagination: {
              paginationModel: {
                pageSize: 100,
                page: 0,
              },
            },
          }}
          pageSizeOptions={[5, 10, 25, 50, 100]}
          checkboxSelection
          disableRowSelectionOnClick
          onColumnWidthChange={(params: GridColumnResizeParams) => {
            setColumnWidths((prev) => ({
              ...prev,
              [params.colDef.field]: params.width,
            }));
          }}
        />
      </Box>
    </Paper>
  );
};

export default MessageDataGrid;
