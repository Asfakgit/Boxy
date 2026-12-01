import { useState } from 'react';
import { Search, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';

const renderCell = (col, row) => (
  col.render ? col.render(row) : row[col.accessor] !== undefined ? row[col.accessor] : '—'
);

const isActionColumn = (col) => col.isAction ?? /^actions?\b/i.test(String(col.header || ''));

/**
 * Phone layout used when a page doesn't pass its own `cardRender`: the first
 * column is the card's title, the rest become label/value rows, and action
 * columns go in a footer. A column can opt out with `mobile: false` or rename
 * its label with `mobileLabel`.
 */
const AutoCard = ({ columns, row }) => {
  const visible = columns.filter(col => col.mobile !== false);
  const [titleCol, ...rest] = visible.filter(col => !isActionColumn(col));
  const actionCols = visible.filter(isActionColumn);

  return (
    <div className="space-y-3">
      {titleCol && <div className="min-w-0 text-sm">{renderCell(titleCol, row)}</div>}
      {rest.length > 0 && (
        <dl className="space-y-2 border-t border-slate-100 dark:border-neutral-800/70 pt-3 text-sm">
          {rest.map((col, idx) => (
            <div key={idx} className="flex items-start justify-between gap-4">
              <dt className="shrink-0 pt-0.5 text-xs text-slate-500 dark:text-neutral-400">{col.mobileLabel || col.header}</dt>
              <dd className="min-w-0 flex justify-end text-right break-words text-slate-700 dark:text-neutral-300 [&>*]:max-w-full">
                {renderCell(col, row)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {actionCols.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 dark:border-neutral-800/70 pt-3">
          {actionCols.map((col, idx) => <div key={idx}>{renderCell(col, row)}</div>)}
        </div>
      )}
    </div>
  );
};

export const Table = ({
  columns,
  data = [],
  searchable = true,
  searchPlaceholder = 'Search records...',
  onRowClick,
  emptyMessage = 'No records found.',
  cardRender,
  actions
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Filter data
  const filteredData = data.filter((item) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return Object.values(item).some(val => 
      val !== null && val !== undefined && typeof val !== 'object' && String(val).toLowerCase().includes(term)
    );
  });

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const paginatedData = filteredData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-4">
      {(searchable || actions) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {searchable ? (
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" strokeWidth={1.8} />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="w-full h-10 pl-10 pr-4 text-sm bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-lg focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-colors text-slate-800 dark:text-neutral-100 placeholder-slate-400"
              />
            </div>
          ) : <div />}
          {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
        </div>
      )}

      {/* Desktop / Tablet Table View */}
      <div className={`hidden md:block bg-white dark:bg-neutral-950 rounded-xl border border-slate-200 dark:border-neutral-800 overflow-hidden`}>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-neutral-900/60 border-b border-slate-200 dark:border-neutral-800 text-xs font-medium text-slate-500 dark:text-neutral-400">
                {columns.map((col, idx) => (
                  <th key={idx} className={`py-3 px-3 sm:px-4 whitespace-nowrap ${col.className || ''}`}>
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/70 text-sm text-slate-700 dark:text-neutral-300">
              {paginatedData.map((row, rowIdx) => (
                  <tr
                    key={row.id || row.code || rowIdx}
                    onClick={() => onRowClick && onRowClick(row)}
                    className={`transition-colors duration-150 ${onRowClick ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-neutral-900' : 'hover:bg-slate-50/60 dark:hover:bg-neutral-900/50'}`}
                  >
                    {columns.map((col, colIdx) => (
                      <td key={colIdx} className={`py-3 px-3 sm:px-4 whitespace-nowrap ${col.className || ''}`}>
                        {renderCell(col, row)}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {paginatedData.length === 0 && (
          <div className="py-14 px-4 flex flex-col items-center justify-center gap-2.5 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-neutral-900 text-slate-400 flex items-center justify-center">
              <Inbox className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <p className="text-sm text-slate-500 dark:text-neutral-400 max-w-xs">{emptyMessage}</p>
          </div>
        )}
      </div>

      {/* Phone card view */}
      <div className="md:hidden space-y-3">
        {paginatedData.length > 0 ? (
          paginatedData.map((row, rowIdx) => (
            <div 
              key={row.id || row.code || rowIdx}
              onClick={() => onRowClick && onRowClick(row)}
              className={`bg-white dark:bg-neutral-950 rounded-xl border border-slate-200 dark:border-neutral-800 p-4 ${onRowClick ? 'cursor-pointer active:bg-slate-50 dark:active:bg-neutral-900 transition-colors' : ''}`}
            >
              {cardRender ? cardRender(row) : <AutoCard columns={columns} row={row} />}
            </div>
          ))
        ) : (
          <div className="bg-white dark:bg-neutral-950 rounded-xl border border-slate-200 dark:border-neutral-800 p-8 text-center text-slate-400 flex flex-col items-center gap-2">
            <Inbox className="w-8 h-8 text-slate-300 dark:text-slate-600" strokeWidth={1.75} />
            <p className="text-sm">{emptyMessage}</p>
          </div>
        )}
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-1 pt-1 text-xs text-slate-500 dark:text-neutral-400">
          <span>Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, filteredData.length)} of {filteredData.length} entries</span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 dark:border-neutral-800 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-neutral-900 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.8} />
            </button>
            <span className="font-medium px-2 text-slate-700 dark:text-neutral-300">Page {currentPage} of {totalPages}</span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 dark:border-neutral-800 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-neutral-900 transition-colors"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
