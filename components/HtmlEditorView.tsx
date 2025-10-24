import React, { useRef, useEffect, useState, useCallback } from 'react';

// Quill 타입은 전역으로 로드되므로 declare를 사용합니다.
declare var Quill: any;

const HtmlEditorView: React.FC = () => {
    const quillRef = useRef<any>(null);
    const editorContainerRef = useRef<HTMLDivElement>(null);
    const toolbarContainerRef = useRef<HTMLDivElement>(null);

    const [html, setHtml] = useState('');
    const [filename, setFilename] = useState('page.html');
    const [status, setStatus] = useState<{ text: string; level: 'info' | 'ok' | 'err' | 'pending' }>({ text: '준비 완료', level: 'info' });
    
    // 표(Table) 상태 관리
    const [tableRows, setTableRows] = useState(3);
    const [tableCols, setTableCols] = useState(3);
    const [colWidth, setColWidth] = useState(100);

    // 표(Table) 선택 추적을 위한 Refs
    const currentTableRef = useRef<HTMLTableElement | null>(null);
    const currentCellRef = useRef<HTMLTableCellElement | null>(null);
    const currentColIndexRef = useRef<number | null>(null);


    // Quill 에디터 초기화
    useEffect(() => {
        if (editorContainerRef.current && toolbarContainerRef.current && !quillRef.current) {
            const quill = new Quill(editorContainerRef.current, {
                modules: {
                    toolbar: {
                        container: toolbarContainerRef.current,
                    }
                },
                theme: 'snow',
                placeholder: '여기에 내용을 입력하세요...'
            });

            quillRef.current = quill;

            const initialContent = `
                <h1>여기에 제목을 입력하세요</h1>
                <p>Quill 기반의 새로운 WYSIWYG 편집기입니다. 다양한 기능을 사용해보세요.</p>
                <ol><li><strong>청소일:</strong>&nbsp;</li><li><strong>청소내용:</strong>&nbsp;</li><li><strong>소요시간:</strong>&nbsp;</li><li><strong>날씨:</strong>&nbsp;</li><li><strong>문제점:</strong>&nbsp;</li><li><strong>건의사항:</strong>&nbsp;</li><li><strong>기타:</strong>&nbsp;</li></ol><p><br></p><ul><li>청소전 사진</li></ul><p><br></p><ul><li>청소후 사진</li></ul>
            `;
            quill.clipboard.dangerouslyPasteHTML(initialContent);
            setHtml(quill.root.innerHTML);

            const textChangeHandler = () => {
                setHtml(quill.root.innerHTML);
            };
            quill.on('text-change', textChangeHandler);

            return () => {
                quill.off('text-change', textChangeHandler);
            };
        }
    }, []);

    // 표(Table) 선택 추적 로직
    useEffect(() => {
        const findAncestorTable = (node: Node | null): HTMLTableElement | null => {
            while (node) {
                if (node.nodeName === 'TABLE') return node as HTMLTableElement;
                node = node.parentElement;
            }
            return null;
        };

        const selectionChangeHandler = () => {
            const sel = document.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            
            const node = sel.anchorNode && (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode);
            if (!node || !editorContainerRef.current?.contains(node)) {
                 currentTableRef.current = null;
                 currentCellRef.current = null;
                 currentColIndexRef.current = null;
                 return;
            }

            const table = findAncestorTable(node);
            currentTableRef.current = table;

            if (table) {
                // FIX: Cast the result of `.closest()` to `HTMLTableCellElement | null` to match the ref's type.
                const cell = (node as HTMLElement).closest('td, th') as HTMLTableCellElement | null;
                currentCellRef.current = cell;
                if (cell) {
                    const row = cell.parentElement;
                    if (row) {
                        currentColIndexRef.current = Array.prototype.indexOf.call(row.children, cell);
                    } else {
                        currentColIndexRef.current = null;
                    }
                } else {
                    currentColIndexRef.current = null;
                }
            } else {
                currentCellRef.current = null;
                currentColIndexRef.current = null;
            }
        };
        document.addEventListener('selectionchange', selectionChangeHandler);
        return () => document.removeEventListener('selectionchange', selectionChangeHandler);
    }, []);

    // --- 표(Table) 조작 핸들러 ---
    const handleInsertTable = () => {
        const createTableHTML = (rows: number, cols: number) => {
            let html = '<div class="quill-table-wrapper"><table class="inserted-table" style="border-collapse: collapse; width: 100%; border: 1px solid #ddd;">';
            for (let r = 0; r < rows; r++) {
                html += '<tr>';
                for (let c = 0; c < cols; c++) {
                    html += `<td style="border: 1px solid #ccc; padding: 6px; min-width: 40px;"><p><br></p></td>`;
                }
                html += '</tr>';
            }
            html += '</table></div><p><br></p>';
            return html;
        };

        const htmlToInsert = createTableHTML(tableRows, tableCols);
        const quill = quillRef.current;
        if (!quill) return;
        const range = quill.getSelection(true);
        if (range) {
            quill.clipboard.dangerouslyPasteHTML(range.index, htmlToInsert, 'user');
        } else {
            quill.clipboard.dangerouslyPasteHTML(quill.getLength() - 1, htmlToInsert, 'user');
        }
    };

    const needTable = useCallback(() => {
        if (!currentTableRef.current) {
            setStatus({ text: '작업하려면 테이블 내의 셀을 먼저 클릭하세요.', level: 'err' });
            return false;
        }
        return true;
    }, []);
    
    const handleAddRow = () => {
        if (!needTable()) return;
        const table = currentTableRef.current!;
        // FIX: Cast `tr` to `HTMLTableRowElement | null` to resolve `unknown` type errors when accessing its properties.
        const tr = (currentCellRef.current ? currentCellRef.current.parentElement : table.querySelector('tr:last-child')) as HTMLTableRowElement | null;
        if (!tr) return;

        const cols = tr.children.length;
        const newTr = document.createElement('tr');
        for (let i = 0; i < cols; i++) {
            const td = document.createElement('td');
            td.style.border = '1px solid #ccc';
            td.style.padding = '6px';
            td.style.minWidth = '40px';
            td.innerHTML = '<p><br></p>';
            newTr.appendChild(td);
        }
        tr.parentElement!.insertBefore(newTr, tr.nextSibling);
    };

    const handleAddCol = () => {
        if (!needTable()) return;
        const table = currentTableRef.current!;
        const idx = currentColIndexRef.current !== null ? currentColIndexRef.current : 0;
        
        // FIX: Explicitly type `tr` as `HTMLTableRowElement` to resolve errors when accessing `children` and `appendChild`.
        Array.from(table.querySelectorAll('tr')).forEach((tr: HTMLTableRowElement) => {
            const td = document.createElement('td');
            td.style.border = '1px solid #ccc';
            td.style.padding = '6px';
            td.style.minWidth = '40px';
            td.innerHTML = '<p><br></p>';
            if (tr.children.length > idx) {
                tr.children[idx].after(td);
            } else {
                tr.appendChild(td);
            }
        });
    };

    const handleDelRow = () => {
        if (!needTable() || !currentCellRef.current) return;
        const tr = currentCellRef.current.parentElement as HTMLTableRowElement | null;
        if (tr && tr.parentElement) {
             if (tr.parentElement.children.length > 1) { // 마지막 행은 삭제하지 않음
                tr.parentElement.removeChild(tr);
            } else {
                 setStatus({ text: '테이블의 마지막 행은 삭제할 수 없습니다.', level: 'err' });
            }
        }
    };
    
    const handleDelCol = () => {
        if (!needTable() || currentColIndexRef.current === null) return;
        const table = currentTableRef.current!;
        const idx = currentColIndexRef.current;

        // FIX: Explicitly type `tr` as `HTMLTableRowElement` to resolve `unknown` type errors when accessing `children` and `removeChild`.
        Array.from(table.querySelectorAll('tr')).forEach((tr: HTMLTableRowElement) => {
            if (tr.children.length > 1 && tr.children[idx]) { // 마지막 열은 삭제하지 않음
                tr.removeChild(tr.children[idx]);
            } else {
                 // FIX: Corrected error message to refer to 'column' (열) instead of 'row' (행).
                 setStatus({ text: '테이블의 마지막 열은 삭제할 수 없습니다.', level: 'err' });
            }
        });
    };
    
    const handleDelTable = () => {
        if (!needTable()) return;
        const table = currentTableRef.current!;
        const wrapper = table.closest('.quill-table-wrapper');
        if (wrapper && wrapper.parentElement) {
            wrapper.parentElement.removeChild(wrapper);
        } else if (table.parentElement) {
            table.parentElement.removeChild(table);
        }
        currentTableRef.current = null;
        currentCellRef.current = null;
        currentColIndexRef.current = null;
    };
    
    const handleSetColWidth = () => {
        if (!needTable() || currentColIndexRef.current === null) return;
        const table = currentTableRef.current!;
        const idx = currentColIndexRef.current;
        // FIX: Explicitly type `tr` as `HTMLTableRowElement` to resolve `unknown` type errors when accessing `children`.
        Array.from(table.querySelectorAll('tr')).forEach((tr: HTMLTableRowElement) => {
            const cell = tr.children[idx] as HTMLElement;
            if (cell) cell.style.width = `${colWidth}px`;
        });
    };
    // --- 내보내기 및 관리 핸들러 ---
    const handleDownloadHtml = () => {
        const fullHtml = `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${filename}</title>\n</head>\n<body>\n${html}\n</body>\n</html>`;
        const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || 'page.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleCopyHtml = async () => {
        const fullHtml = `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${filename}</title>\n</head>\n<body>\n${html}\n</body>\n</html>`;
        try {
            await navigator.clipboard.writeText(fullHtml);
            setStatus({ text: 'HTML이 클립보드에 복사되었습니다.', level: 'ok' });
        } catch (e) {
            setStatus({ text: '클립보드 복사 실패.', level: 'err' });
        }
    };

    const handleClear = () => {
        if (quillRef.current && window.confirm("편집기 내용을 모두 지우시겠습니까?")) {
            quillRef.current.setContents([]);
        }
    };

    const statusColor = {
        info: 'text-gray-500 dark:text-gray-400',
        ok: 'text-green-600 dark:text-green-400',
        err: 'text-red-600 dark:text-red-400',
        pending: 'text-blue-600 dark:text-blue-400',
    };

    return (
        <div className="space-y-6">
            <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
                <h2 className="text-2xl font-bold mb-1 text-gray-900 dark:text-gray-100">콘텐츠 편집기 (Quill.js + Table)</h2>
                <p className="text-gray-600 dark:text-gray-400">
                  새로운 Quill.js 기반 편집기를 사용하여 콘텐츠를 작성하고 표를 편집한 후 HTML로 내보내세요.
                </p>
            </section>
            
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg">
                <div ref={toolbarContainerRef} className="p-2 border-b border-gray-200 dark:border-gray-700">
                    <span className="ql-formats">
                        <select className="ql-header" defaultValue=""><option value="1">제목 1</option><option value="2">제목 2</option><option value="">본문</option></select>
                        <button className="ql-bold"></button><button className="ql-italic"></button><button className="ql-underline"></button><button className="ql-strike"></button>
                    </span>
                    <span className="ql-formats"><select className="ql-color"></select><select className="ql-background"></select></span>
                    <span className="ql-formats"><button className="ql-list" value="ordered"></button><button className="ql-list" value="bullet"></button><button className="ql-blockquote"></button></span>
                    <span className="ql-formats"><button className="ql-link"></button><button className="ql-video"></button></span>
                    <span className="ql-formats"><button className="ql-clean"></button></span>
                </div>
                {/* --- 표(Table) 컨트롤 툴바 --- */}
                <div className="p-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                    <button onClick={handleInsertTable} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">테이블 삽입</button>
                    <label className="text-sm">행: <input type="number" min="1" value={tableRows} onChange={e => setTableRows(parseInt(e.target.value))} className="w-16 p-1 border rounded-md dark:bg-gray-600 dark:border-gray-500" /></label>
                    <label className="text-sm">열: <input type="number" min="1" value={tableCols} onChange={e => setTableCols(parseInt(e.target.value))} className="w-16 p-1 border rounded-md dark:bg-gray-600 dark:border-gray-500" /></label>
                    <div className="w-px h-6 bg-gray-300 dark:bg-gray-600"></div>
                    <button onClick={handleAddRow} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">행 추가</button>
                    <button onClick={handleAddCol} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">열 추가</button>
                    <button onClick={handleDelRow} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">행 삭제</button>
                    <button onClick={handleDelCol} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">열 삭제</button>
                    <div className="w-px h-6 bg-gray-300 dark:bg-gray-600"></div>
                    <label className="text-sm">열 너비(px): <input type="number" min="20" value={colWidth} onChange={e => setColWidth(parseInt(e.target.value))} className="w-20 p-1 border rounded-md dark:bg-gray-600 dark:border-gray-500" /></label>
                    <button onClick={handleSetColWidth} className="px-3 py-1 text-sm font-medium bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-500">설정</button>
                    <button onClick={handleDelTable} className="px-3 py-1 text-sm font-medium text-red-600 bg-red-50 border border-red-300 rounded-md shadow-sm hover:bg-red-100 dark:bg-red-900/50 dark:border-red-600 dark:text-red-300 dark:hover:bg-red-900">테이블 삭제</button>
                </div>
                <div ref={editorContainerRef} style={{ height: '450px' }}></div>
            </div>

            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg space-y-4">
                <h3 className="text-xl font-semibold">내보내기 및 관리</h3>
                 <div className={`p-2 text-sm font-medium ${statusColor[status.level]}`}>
                    상태: {status.text}
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                     <button onClick={handleCopyHtml} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700">HTML 복사</button>
                    <button onClick={handleDownloadHtml} className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md shadow-sm hover:bg-green-700">HTML 다운로드</button>
                    <button onClick={handleClear} className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md shadow-sm hover:bg-red-700">초기화</button>
                    <input
                        type="text"
                        value={filename}
                        onChange={(e) => setFilename(e.target.value)}
                        placeholder="파일 이름 (예: page.html)"
                        className="flex-grow min-w-[200px] px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm sm:text-sm"
                    />
                </div>
                <div>
                     <textarea
                        readOnly
                        value={`<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${filename}</title>\n</head>\n<body>\n${html}\n</body>\n</html>`}
                        rows={10}
                        className="w-full mt-2 p-2 font-mono text-sm border rounded-md bg-gray-50 dark:bg-gray-900 border-gray-300 dark:border-gray-700"
                        aria-label="Exported HTML"
                    />
                </div>
            </div>
        </div>
    );
};

export default HtmlEditorView;