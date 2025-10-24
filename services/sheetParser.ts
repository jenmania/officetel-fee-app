import { SheetData } from '../types';

// XLSX 라이브러리는 index.html의 script 태그를 통해 전역으로 로드됩니다.
declare var XLSX: any;

function processSheetData(jsonData: any[][]): SheetData {
    // 데이터 일관성을 위해 모든 셀 데이터를 문자열 타입으로 변환합니다.
    // 날짜 객체는 MySQL DATETIME 형식과 호환되도록 변환합니다.
    return jsonData.map(row =>
        row.map(cell => {
            if (cell instanceof Date) {
                // UTC 기준으로 'YYYY-MM-DDTHH:mm:ss.sssZ' 형식이므로, KST(UTC+9)를 고려하여 시간을 보정합니다.
                const tzoffset = cell.getTimezoneOffset() * 60000; // 로컬 시간과의 차이 (밀리초)
                const localISOTime = new Date(cell.getTime() - tzoffset).toISOString().slice(0, 19).replace('T', ' ');
                return localISOTime;
            }
            return (cell !== null && cell !== undefined) ? String(cell) : "";
        })
    );
}


export function parseSheetFile(file: File, encoding: string = 'UTF-8'): Promise<SheetData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fileExtension = file.name.split('.').pop()?.toLowerCase();

    reader.onload = (event: ProgressEvent<FileReader>) => {
      try {
        if (!event.target?.result) {
          return reject(new Error("파일을 읽는 데 실패했습니다."));
        }

        if (fileExtension === 'csv') {
          const text = event.target.result as string;
          const rows = text.trim().split(/\r?\n/);
          const data = rows.map(row => {
            // 이 코드는 간단한 CSV 파서입니다.
            // 따옴표 안에 쉼표가 있는 경우 등 복잡한 케이스는 처리하지 못할 수 있습니다.
            return row.split(',');
          });
          resolve(data);
        } else if (fileExtension === 'xls' || fileExtension === 'xlsx') {
          if (typeof XLSX === 'undefined') {
            throw new Error("Excel 파싱 라이브러리(xlsx.js)를 로드하지 못했습니다. 인터넷 연결을 확인해주세요.");
          }
          const data = event.target.result;
          const workbook = XLSX.read(data, { type: 'array', cellDates: true });
          const sheetName = workbook.SheetNames[0];
          if (!sheetName) {
            return resolve([]);
          }
          const worksheet = workbook.Sheets[sheetName];
          const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
          
          resolve(processSheetData(jsonData));
        } else {
           reject(new Error('지원되지 않는 파일 형식입니다. CSV, XLS, XLSX 파일만 지원됩니다.'));
        }
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = (error) => {
      reject(error);
    };

    if (fileExtension === 'csv') {
      reader.readAsText(file, encoding);
    } else if (fileExtension === 'xls' || fileExtension === 'xlsx') {
      reader.readAsArrayBuffer(file);
    } else {
      reject(new Error('지원되지 않는 파일 형식입니다. CSV, XLS, XLSX 파일만 지원됩니다.'));
    }
  });
}

export function parseMultiSheetFile(file: File): Promise<Record<string, SheetData>> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const fileExtension = file.name.split('.').pop()?.toLowerCase();

    if (fileExtension !== 'xls' && fileExtension !== 'xlsx') {
        return reject(new Error('지원되지 않는 파일 형식입니다. XLS, XLSX 파일만 지원됩니다.'));
    }

    reader.onload = (event: ProgressEvent<FileReader>) => {
      try {
        if (!event.target?.result) {
          return reject(new Error("파일을 읽는 데 실패했습니다."));
        }
        if (typeof XLSX === 'undefined') {
          throw new Error("Excel 파싱 라이브러리(xlsx.js)를 로드하지 못했습니다. 인터넷 연결을 확인해주세요.");
        }
        const data = event.target.result;
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const result: Record<string, SheetData> = {};

        workbook.SheetNames.forEach(sheetName => {
            if (!sheetName) return;
            const worksheet = workbook.Sheets[sheetName];
            const jsonData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });
            if (jsonData.length > 0) {
              result[sheetName] = processSheetData(jsonData);
            }
        });
        
        if (Object.keys(result).length === 0) {
            return reject(new Error("파일에 읽을 수 있는 시트가 없습니다."));
        }

        resolve(result);
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = (error) => {
      reject(error);
    };

    reader.readAsArrayBuffer(file);
  });
}