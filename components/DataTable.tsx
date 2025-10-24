
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { SheetData } from '../types';
import { FilterIcon, PrintIcon } from '../constants';

// --- 실행 취소/다시 실행을 위한 새 아이콘 ---
const UndoIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 15l-3-3m0 0l3-3m-3 3h8a5 5 0 000-10H6" />
  </svg>
);

const RedoIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 15l3-3m0 0l-3-3m3 3H5a5 5 0 000 10h6" />
  </svg>
);


interface DataTableProps {
  title: string;
  data: SheetData;
  onRowClick?: (rowIndex: number) => void;
  selectedRowIndex?: number | null;
  emptyMessage?: string;
  headerRowIndex?: number;
  onHeaderRowChange?: (index: number) => void;
  headerControlValue?: number;
  maxHeaderValue?: number;
  linkColumnIndex?: number;
  onDataChange?: (newData: SheetData) => void;
}

const formatCellValue = (value: string | number): string => {
  if (value === null || value === undefined) return '';
  const strValue = String(value).trim();

  // 1. 패턴으로 YYYY-MM-DD 형식을 먼저 찾습니다.
  // 이 방법은 new Date()의 타임존 해석 문제를 피할 수 있어 가장 안정적입니다.
  const isoDatePattern = /^(\d{4}-\d{2}-\d{2})/;
  const match = strValue.match(isoDatePattern);

  if (match) {
    // 'YYYY-MM-DD' 또는 'YYYY-MM-DD HH:MM:SS' 같은 형식에서 날짜 부분만 정확히 추출합니다.
    return match[1];
  }

  // 2. 위 패턴에 맞지 않으면, 숫자 형식인지 확인합니다.
  const numStr = strValue.replace(/,/g, '');
  if (/^-?\d+(\.\d+)?$/.test(numStr) && !isNaN(parseFloat(numStr))) {
    const num = parseFloat(numStr);
    return num.toLocaleString('ko-KR');
  }
  
  // 3. 마지막으로, 'Mon Jul 22...' 같은 다른 날짜 형식을 new Date()로 파싱 시도합니다.
  const date = new Date(strValue);
  // 유효한 날짜 객체이고, 원본이 순수한 숫자가 아니었는지 확인합니다. (예: "1999" 방지)
  if (date instanceof Date && !isNaN(date.getTime()) && isNaN(Number(strValue))) {
    const year = date.getFullYear();
    // new Date("1") 같이 1970년으로 파싱되는 경우 등 비정상적인 결과 방지
    if (year < 1900) return strValue; 
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // 어떤 형식에도 해당하지 않으면 원본 값을 반환합니다.
  return strValue;
};


const DataTable: React.FC<DataTableProps> = ({ 
  title, 
  data, 
  onRowClick, 
  selectedRowIndex, 
  emptyMessage = "데이터가 없습니다.",
  headerRowIndex = 0,
  onHeaderRowChange,
  headerControlValue,
  maxHeaderValue,
  linkColumnIndex,
  onDataChange,
}) => {
  const [tableData, setTableData] = useState<SheetData>(data);
  const [history, setHistory] = useState<SheetData[]>([data]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const [sortConfig, setSortConfig] = useState<{ key: number; direction: 'ascending' | 'descending' } | null>(null);
  const [filters, setFilters] = useState<{ [key: number]: Set<string> }>({});
  const [openFilterMenu, setOpenFilterMenu] = useState<number | null>(null);
  
  const [columnWidths, setColumnWidths] = useState<number[]>([]);
  const [columnOrder, setColumnOrder] = useState<number[]>([]);
  const [draggingColumn, setDraggingColumn] = useState<number | null>(null);
  const [resizingColumn, setResizingColumn] = useState<{ index: number; startX: number; startWidth: number } | null>(null);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; colIndex: number } | null>(null);

  const filterMenuRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resizeHandleClickTimeout = useRef<number | null>(null);

  // data prop이 변경될 때 내부 상태를 동기화합니다.
  useEffect(() => {
    setTableData(data);
    setHistory([data]);
    setHistoryIndex(0);
    setEditingCell(null); // 모든 편집을 취소합니다.
    setSortConfig(null);
    setFilters({});
  }, [data]);
  
  const headers = useMemo(() => (tableData && tableData.length > 0) ? (tableData[headerRowIndex] || []) : [], [tableData, headerRowIndex]);

  // 컬럼 자동 크기 조정을 위해 텍스트 너비를 측정하는 유틸리티입니다.
  const measureText = useCallback((text: string) => {
    if (!canvasRef.current) {
        canvasRef.current = document.createElement("canvas");
    }
    const context = canvasRef.current.getContext("2d");
    if (context) {
        context.font = "14px Arial"; // 테이블 폰트 크기 및 계열과 일치해야 합니다.
        return context.measureText(text).width;
    }
    return text.length * 8; // 대체 값
  }, []);

  const autoFitColumn = useCallback((originalColIndex: number) => {
    const headerText = headers[originalColIndex] || '';
    let maxWidth = measureText(headerText) + 45; // 헤더를 기준으로 기본 너비를 정하고, 패딩/아이콘 공간을 추가합니다.

    tableData.forEach((row, rowIndex) => {
        if (rowIndex === headerRowIndex) return;
        const cellText = formatCellValue(row[originalColIndex] || '');
        const cellWidth = measureText(cellText) + 32;
        if (cellWidth > maxWidth) maxWidth = cellWidth;
    });

    const displayIndex = columnOrder.indexOf(originalColIndex);
    if(displayIndex === -1) return;

    setColumnWidths(prev => {
        const newWidths = [...prev];
        newWidths[displayIndex] = Math.min(Math.max(maxWidth, 100), 500); // 너비를 제한합니다.
        return newWidths;
    });
  }, [headers, tableData, headerRowIndex, measureText, columnOrder]);
  
  useEffect(() => {
    if (headers.length > 0) {
      if(columnOrder.length !== headers.length) {
          const newOrder = headers.map((_, i) => i);
          setColumnOrder(newOrder);
      }
      
      const newWidths = headers.map((header, colIndex) => {
          let maxWidth = measureText(header || '') + 45;
          tableData.forEach((row, rowIndex) => {
              if (rowIndex === headerRowIndex) return;
              const cellText = formatCellValue(row[colIndex] || '');
              const cellWidth = measureText(cellText) + 32;
              if (cellWidth > maxWidth) maxWidth = cellWidth;
          });
          return Math.min(Math.max(maxWidth, 100), 500);
      });
      setColumnWidths(newWidths);
    }
  }, [headers.length, data]); // 헤더가 변경되거나 원본 데이터가 변경될 때만 다시 계산합니다.

  // 외부를 클릭할 때 필터 메뉴를 닫습니다.
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (filterMenuRef.current && !filterMenuRef.current.contains(event.target as Node)) {
            setOpenFilterMenu(null);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  // 컬럼 크기 조정 효과
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
        if (!resizingColumn) return;
        const deltaX = e.clientX - resizingColumn.startX;
        const newWidth = resizingColumn.startWidth + deltaX;
        setColumnWidths(prev => {
            const newWidths = [...prev];
            newWidths[resizingColumn.index] = Math.max(newWidth, 50);
            return newWidths;
        });
    };
    const handleMouseUp = () => {
        setResizingColumn(null);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    };
    if (resizingColumn) {
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingColumn]);


  const uniqueColumnValues = useMemo(() => {
    if (!tableData || tableData.length <= 1) return new Map<number, string[]>();
    const uniqueValuesMap = new Map<number, Set<string>>();
    const dataRows = tableData.filter((_, index) => index !== headerRowIndex);

    if (tableData.length > 0 && tableData[0]) {
      tableData[0].forEach((_, colIndex) => {
        const values = new Set<string>();
        dataRows.forEach(row => {
          const cellValue = row[colIndex];
          values.add(cellValue !== null && cellValue !== undefined ? String(cellValue) : "");
        });
        uniqueValuesMap.set(colIndex, values);
      });
    }
    
    const sortedUniqueValuesMap = new Map<number, string[]>();
    uniqueValuesMap.forEach((valueSet, key) => {
        sortedUniqueValuesMap.set(key, Array.from(valueSet).sort((a, b) => String(b).localeCompare(String(a), 'ko', { numeric: true })));
    });
    return sortedUniqueValuesMap;
  }, [tableData, headerRowIndex]);

  const requestSort = (key: number) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const handleCheckboxFilterChange = (columnIndex: number, value: string, isChecked: boolean) => {
    setFilters(prev => {
      const newFilters = { ...prev };
      const allUniqueValues = uniqueColumnValues.get(columnIndex) || [];
      const currentSelection = prev[columnIndex] ? new Set(prev[columnIndex]) : new Set(allUniqueValues);
      if (isChecked) currentSelection.add(value);
      else currentSelection.delete(value);
      if (currentSelection.size === allUniqueValues.length) delete newFilters[columnIndex];
      else newFilters[columnIndex] = currentSelection;
      return newFilters;
    });
  };

  const handleSelectAllFilter = (columnIndex: number, isChecked: boolean) => {
    setFilters(prev => {
        const newFilters = { ...prev };
        if (isChecked) delete newFilters[columnIndex];
        else newFilters[columnIndex] = new Set<string>();
        return newFilters;
    });
  };

  const processedItems = useMemo(() => {
    if (!tableData || tableData.length === 0) return [];
    
    let items = tableData.map((row, index) => ({ row, originalIndex: index }));
    const headerItem = items.find(item => item.originalIndex === headerRowIndex);
    let dataItems = items.filter(item => item.originalIndex !== headerRowIndex);
    
    const activeFilters = Object.entries(filters);
    if (activeFilters.length > 0) {
        // FIX: Add type assertion for `selectedValues` to resolve TypeScript error `Property 'has' does not exist on type 'unknown'`.
        // This is necessary because `Object.entries` can sometimes widen value types in complex objects.
        dataItems = dataItems.filter(({ row }) => activeFilters.every(([keyStr, selectedValues]) => (selectedValues as Set<string>).has(String(row[parseInt(keyStr, 10)] ?? ""))));
    }

    if (sortConfig) {
      dataItems.sort((a, b) => {
        const aValue = a.row[sortConfig.key] || '';
        const bValue = b.row[sortConfig.key] || '';
        const comparison = String(aValue).localeCompare(String(bValue), 'ko', { numeric: true, sensitivity: 'base' });
        return sortConfig.direction === 'ascending' ? comparison : -comparison;
      });
    }
    
    return headerItem ? [headerItem, ...dataItems] : dataItems;
  }, [tableData, sortConfig, filters, headerRowIndex]);

  const handleCellChangeCommit = (rowIndex: number, colIndex: number, newValue: string) => {
    const newData = tableData.map((row, rIndex) => {
        if (rIndex === rowIndex) {
            const newRow = [...row];
            newRow[colIndex] = newValue;
            return newRow;
        }
        return row;
    });

    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newData);
    setHistory(newHistory);
    setHistoryIndex(historyIndex + 1);
    
    setTableData(newData);
    setEditingCell(null);
    onDataChange?.(newData);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setTableData(history[newIndex]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setTableData(history[newIndex]);
    }
  };

  const handlePrint = () => {
    if (!tableRef.current) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('팝업이 차단되었습니다. 인쇄 기능을 사용하려면 이 사이트의 팝업을 허용해주세요.');
      return;
    }
    const tableToPrint = tableRef.current.cloneNode(true) as HTMLTableElement;
    tableToPrint.querySelectorAll('.sort-icon, .filter-button-wrapper, .resize-handle').forEach(el => el.remove());
    printWindow.document.write(`
      <html><head><title>${document.title} - ${title} 인쇄</title><style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; line-height: 1.5; }
      h1 { font-size: 1.5rem; margin-bottom: 1rem; }
      table { border-collapse: collapse; width: 100%; font-size: 0.8rem; table-layout: auto; }
      th, td { border: 1px solid #ddd; padding: 8px; text-align: left; white-space: nowrap; }
      thead { display: table-header-group; background-color: #f2f2f2; }
      th { font-weight: bold; } tr { page-break-inside: avoid; }
      @page { size: A4 landscape; margin: 15mm; }
      </style></head><body><h1>${title}</h1>
    `);
    printWindow.document.write(tableToPrint.outerHTML);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
  };
  
  const displayedItems = processedItems.filter(item => item.originalIndex !== headerRowIndex);

  const handleResizeStart = (e: React.MouseEvent, displayIndex: number) => {
      e.stopPropagation();
      if (resizeHandleClickTimeout.current) {
          clearTimeout(resizeHandleClickTimeout.current);
          resizeHandleClickTimeout.current = null;
          autoFitColumn(columnOrder[displayIndex]);
          return;
      }
      resizeHandleClickTimeout.current = window.setTimeout(() => {
          resizeHandleClickTimeout.current = null;
      }, 300);

      e.preventDefault();
      setResizingColumn({ index: displayIndex, startX: e.clientX, startWidth: columnWidths[displayIndex] });
  };

  const handleDragStart = (e: React.DragEvent<HTMLTableCellElement>, originalColIndex: number) => {
      e.dataTransfer.setData('application/drag-column-index', String(originalColIndex));
      setDraggingColumn(originalColIndex);
  };
  
  const handleDragOver = (e: React.DragEvent<HTMLTableCellElement>) => e.preventDefault();

  const handleDrop = (e: React.DragEvent<HTMLTableCellElement>, dropAtOriginalColIndex: number) => {
      e.preventDefault();
      if (draggingColumn === null) return;
      const newOrder = [...columnOrder];
      const newWidths = [...columnWidths];
      const dragPos = columnOrder.indexOf(draggingColumn);
      const dropPos = columnOrder.indexOf(dropAtOriginalColIndex);
      if (dragPos === -1 || dropPos === -1) return;
      const [draggedItem] = newOrder.splice(dragPos, 1);
      newOrder.splice(dropPos, 0, draggedItem);
      const [draggedWidth] = newWidths.splice(dragPos, 1);
      newWidths.splice(dropPos, 0, draggedWidth);
      setColumnOrder(newOrder);
      setColumnWidths(newWidths);
      setDraggingColumn(null);
  };

  const handleDragEnd = () => setDraggingColumn(null);
  
  const displayValue = headerControlValue !== undefined ? headerControlValue : headerRowIndex;
  const max = maxHeaderValue !== undefined ? maxHeaderValue : (data ? data.length - 1 : 0);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg overflow-hidden max-h-[45vh] flex flex-col">
      <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold">{title}</h3>
           <div className="flex items-center border border-gray-200 dark:border-gray-600 rounded-md">
                <button
                    onClick={handleUndo}
                    disabled={historyIndex === 0}
                    className="flex items-center gap-2 px-3 py-1 text-sm font-medium text-gray-700 bg-gray-100 rounded-l-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="실행 취소 (Ctrl+Z)"
                >
                    <UndoIcon />
                </button>
                <div className="w-px h-5 bg-gray-200 dark:bg-gray-600"></div>
                <button
                    onClick={handleRedo}
                    disabled={historyIndex >= history.length - 1}
                    className="flex items-center gap-2 px-3 py-1 text-sm font-medium text-gray-700 bg-gray-100 rounded-r-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    title="다시 실행 (Ctrl+Y)"
                >
                    <RedoIcon />
                </button>
            </div>
          <button
              onClick={handlePrint}
              disabled={!tableData || tableData.length === 0}
              className="flex items-center gap-2 px-3 py-1 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
              title="현재 테이블 인쇄"
          >
              {/* FIX: Use PrintIcon as a component */}
              <PrintIcon /> <span>인쇄</span>
          </button>
        </div>
        {onHeaderRowChange && (
          <div className="flex items-center space-x-2">
            <label htmlFor={`${title}-header-row`} className="text-sm font-medium text-gray-600 dark:text-gray-300">헤더 행:</label>
            <input
              type="number" id={`${title}-header-row`} value={displayValue}
              onChange={(e) => { const newIndex = parseInt(e.target.value, 10); if (!isNaN(newIndex) && newIndex >= 0 && newIndex <= max) onHeaderRowChange(newIndex); }}
              min="0" max={max} className="w-20 p-1 border rounded-md bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500 text-sm"
              disabled={!tableData || tableData.length === 0}
            />
          </div>
        )}
      </div>
      
      {tableData && tableData.length > 0 ? (
        <div className="overflow-auto flex-grow">
          <table ref={tableRef} className="w-full text-sm text-left text-gray-500 dark:text-gray-400 border-collapse" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              {columnOrder.map((colIndex, displayIndex) => (<col key={colIndex} style={{ width: `${columnWidths[displayIndex]}px` }} />))}
            </colgroup>
            <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400 sticky top-0 z-10">
              <tr>
                {columnOrder.map((colIndex, displayIndex) => {
                  const isSorted = sortConfig?.key === colIndex;
                  const sortIcon = isSorted ? (sortConfig?.direction === 'ascending' ? '▲' : '▼') : '';
                  const isFiltered = filters[colIndex] !== undefined;
                  const isDragging = draggingColumn === colIndex;
                  return (
                    <th key={colIndex} scope="col" draggable onDragStart={(e) => handleDragStart(e, colIndex)} onDragOver={handleDragOver} onDrop={(e) => handleDrop(e, colIndex)} onDragEnd={handleDragEnd}
                        className={`px-4 py-3 select-none transition-colors relative border-b dark:border-gray-600 border-r last:border-r-0 ${linkColumnIndex === colIndex ? 'bg-blue-100 dark:bg-blue-900/40' : ''} ${isDragging ? 'opacity-50 bg-blue-200' : ''}`}>
                      <div className="flex items-center justify-between">
                         <div onClick={() => requestSort(colIndex)} className={`flex-grow flex items-center cursor-pointer hover:text-gray-900 dark:hover:text-white ${isSorted ? 'text-blue-600 dark:text-blue-300' : ''}`}>
                            <span>{headers[colIndex] || `Column ${colIndex + 1}`}</span>
                            <span className="ml-1 w-4 text-center sort-icon">{sortIcon}</span>
                         </div>
                         <div className="relative ml-2 filter-button-wrapper">
                            <button onClick={(e) => { e.stopPropagation(); setOpenFilterMenu(openFilterMenu === colIndex ? null : colIndex); }} className={`p-1 rounded-full transition-colors ${isFiltered ? 'bg-blue-200 dark:bg-blue-800 text-blue-700 dark:text-blue-200' : 'text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600'}`}>
                                {/* FIX: Use FilterIcon as a component */}
                                <FilterIcon />
                            </button>
                            {openFilterMenu === colIndex && 
                              <FilterMenu ref={filterMenuRef} columnIndex={colIndex} allValues={uniqueColumnValues.get(colIndex) || []} currentSelection={filters[colIndex]} onSelectAll={handleSelectAllFilter} onCheckboxChange={handleCheckboxFilterChange} position={displayIndex < 2 ? 'left' : 'right'} />}
                         </div>
                      </div>
                      <div onMouseDown={(e) => handleResizeStart(e, displayIndex)} className="absolute top-0 right-0 h-full w-2 cursor-col-resize z-20 resize-handle"/>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {displayedItems.length > 0 ? displayedItems.map(({ row, originalIndex }) => (
                  <tr key={originalIndex} onClick={() => onRowClick?.(originalIndex)} className={`${onRowClick ? 'cursor-pointer' : ''} ${selectedRowIndex === originalIndex ? 'bg-blue-100 dark:bg-blue-900/50' : 'bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-600'}`}>
                    {columnOrder.map((colIndex) => {
                      const isEditing = editingCell?.rowIndex === originalIndex && editingCell?.colIndex === colIndex;
                      return (
                        <td key={colIndex} onDoubleClick={() => setEditingCell({ rowIndex: originalIndex, colIndex })}
                            className={`px-4 py-2 whitespace-nowrap overflow-hidden text-ellipsis border-r last:border-r-0 dark:border-gray-600 ${ linkColumnIndex === colIndex ? 'bg-blue-50 dark:bg-blue-900/20 font-medium text-blue-800 dark:text-blue-200' : ''}`}
                            title={String(row[colIndex] ?? '')}
                        >
                          {isEditing ? (
                              <input
                                  type="text"
                                  defaultValue={row[colIndex] ?? ''}
                                  autoFocus
                                  onBlur={(e) => handleCellChangeCommit(originalIndex, colIndex, e.target.value)}
                                  onKeyDown={(e) => {
                                      if (e.key === 'Enter') e.currentTarget.blur();
                                      if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="w-full h-full p-0 m-0 border-none bg-blue-50 dark:bg-gray-600 focus:ring-2 focus:ring-blue-500 rounded-sm"
                              />
                          ) : (
                              formatCellValue(row[colIndex])
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )) : (
                <tr><td colSpan={headers.length || 1} className="px-6 py-4 text-center text-gray-500">{Object.keys(filters).length > 0 ? "필터와 일치하는 데이터가 없습니다." : emptyMessage}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex-grow flex items-center justify-center p-4"><p className="text-gray-500">{emptyMessage}</p></div>
      )}
    </div>
  );
};

interface FilterMenuProps {
  columnIndex: number;
  allValues: string[];
  currentSelection: Set<string> | undefined;
  onSelectAll: (columnIndex: number, isChecked: boolean) => void;
  onCheckboxChange: (columnIndex: number, value: string, isChecked: boolean) => void;
  position?: 'left' | 'right';
}

const FilterMenu = React.forwardRef<HTMLDivElement, FilterMenuProps>(
  ({ columnIndex, allValues, currentSelection, onSelectAll, onCheckboxChange, position = 'right' }, ref) => {
    const [searchTerm, setSearchTerm] = useState('');
    const isAllSelected = currentSelection === undefined;

    const sortedAndFilteredValues = useMemo(() => {
      const filtered = searchTerm ? allValues.filter(v => String(v).toLowerCase().includes(searchTerm.toLowerCase())) : allValues;
      if (isAllSelected || !currentSelection) return filtered;
      const selectedItems: string[] = [];
      const unselectedItems: string[] = [];
      for (const value of filtered) {
        if (currentSelection.has(value)) selectedItems.push(value);
        else unselectedItems.push(value);
      }
      return [...selectedItems, ...unselectedItems];
    }, [allValues, searchTerm, currentSelection, isAllSelected]);

    return (
      <div ref={ref} onClick={(e) => e.stopPropagation()} className={`absolute top-full mt-2 w-64 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-md shadow-lg z-30 flex flex-col ${position === 'left' ? 'left-0' : 'right-0'}`}>
        <div className="p-2 border-b border-gray-200 dark:border-gray-600">
            <input type="text" placeholder="검색..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full px-2 py-1 text-sm border rounded-md bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-500 focus:ring-blue-500 focus:border-blue-500"/>
        </div>
        <div className="p-2 border-b border-gray-200 dark:border-gray-600">
          <label className="flex items-center w-full px-2 py-1 text-sm font-semibold hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md cursor-pointer">
            <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={isAllSelected} onChange={(e) => onSelectAll(columnIndex, e.target.checked)} />
            <span className="ml-3">(모두 선택)</span>
          </label>
        </div>
        <div className="overflow-y-auto max-h-60 p-2 text-sm">
            {sortedAndFilteredValues.map((value, i) => {
                const isChecked = isAllSelected || (currentSelection?.has(value) ?? false);
                return (
                    <label key={i} className={`flex items-center w-full px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md cursor-pointer ${isChecked ? 'font-semibold' : ''}`}>
                        <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={isChecked} onChange={(e) => onCheckboxChange(columnIndex, value, e.target.checked)} />
                        <span className="ml-3 truncate" title={value === "" ? "(Blanks)" : value}>{value === "" ? <i className='text-gray-400'>(Blanks)</i> : formatCellValue(value)}</span>
                    </label>
                )
            })}
        </div>
      </div>
    );
  }
);


export default DataTable;
