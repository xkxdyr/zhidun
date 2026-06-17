/**
 * Admin 通用搜索栏组件
 * 替代所有页面中重复的 Card + TextField + Select 搜索筛选模式
 */
import React from 'react';
import {
  Card,
  CardContent,
  Stack,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  type SelectChangeEvent,
} from '@mui/material';
import { Search } from 'lucide-react';

export interface SearchFilter {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}

interface SearchBarProps {
  placeholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  filters?: SearchFilter[];
  filterValues?: Record<string, string>;
  onFilterChange?: (key: string, value: string) => void;
}

export default function SearchBar({
  placeholder = '搜索...',
  searchValue,
  onSearchChange,
  filters = [],
  filterValues = {},
  onFilterChange,
}: SearchBarProps) {
  const handleFilterChange = (key: string) => (e: SelectChangeEvent) => {
    onFilterChange?.(key, e.target.value);
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardContent sx={{ '&:last-child': { pb: 2 } }}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <TextField
            size="small"
            placeholder={placeholder}
            value={searchValue}
            onChange={e => onSearchChange(e.target.value)}
            sx={{ flex: 1, minWidth: 220, maxWidth: 400 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={14} />
                </InputAdornment>
              ),
            }}
          />
          {filters.map(filter => (
            <FormControl key={filter.key} size="small" sx={{ minWidth: 130 }}>
              <InputLabel>{filter.label}</InputLabel>
              <Select
                value={filterValues[filter.key] || ''}
                label={filter.label}
                onChange={handleFilterChange(filter.key)}
              >
                <MenuItem value="">全部</MenuItem>
                {filter.options.map(opt => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
