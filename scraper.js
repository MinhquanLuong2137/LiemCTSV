/**
 * LiemCTSV - Module Quét dữ liệu Chỉ đọc từ iCTSV (scraper.js)
 * -------------------------------------------------------------
 * Chỉ gọi các API đọc dữ liệu (GetCriteriaTypeDetails, GetActivityByUser,
 * GetActivityByCId). Tuyệt đối không ghi/sửa/xóa dữ liệu trên iCTSV.
 */

window.LiemScraper = (function () {
  function buildBookmarkletUrl(targetAppUrl) {
    /* Lưu ý: Tuyệt đối KHÔNG dùng comment // bên trong hàm scraperRoutine
       vì trình duyệt sẽ nén bookmarklet thành 1 dòng khi lưu. */
    const scraperRoutine = async function (APP_URL) {
      if (!location.hostname.includes('ctsv.hust.edu.vn')) {
        alert('Vui lòng mở trang ctsv.hust.edu.vn (mục Điểm rèn luyện) trước khi bấm dấu trang LiemCTSV!');
        return;
      }

      const oldBox = document.getElementById('liem-ctsv-overlay');
      if (oldBox) oldBox.remove();

      const box = document.createElement('div');
      box.id = 'liem-ctsv-overlay';
      box.style.cssText =
        'position:fixed;top:16px;right:16px;z-index:2147483647;background:#fffdf9;color:#1c1917;' +
        'border:2px solid #b91c1c;padding:14px 18px;border-radius:6px;font-family:sans-serif;' +
        'font-size:13.5px;width:350px;line-height:1.45;';
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-weight:800;color:#b91c1c;">LiemCTSV • Quét dữ liệu</span>' +
        '<button id="liem-ctsv-close" style="border:none;background:none;color:#57534e;font-weight:700;cursor:pointer;font-size:15px;">✕</button>' +
        '</div>' +
        '<div id="liem-ctsv-msg" style="margin-top:8px;color:#57534e;">Đang nhận diện phiên đăng nhập...</div>' +
        '<div id="liem-ctsv-actions" style="margin-top:10px;display:none;gap:8px;flex-wrap:wrap;"></div>';
      document.body.appendChild(box);

      document.getElementById('liem-ctsv-close').onclick = function () {
        box.remove();
      };

      const setMsg = function (t) {
        const el = document.getElementById('liem-ctsv-msg');
        if (el) el.textContent = t;
      };

      try {
        let userCode = '';
        let token = '';

        const scanStorage = function (store) {
          for (let i = 0; i < store.length; i++) {
            const k = store.key(i);
            const v = store.getItem(k) || '';
            if (!token && k.toLowerCase().includes('token')) {
              token = v.replace(/^"|"$/g, '');
            }
            if (!userCode) {
              const m = v.match(/"(?:UserCode|UserName|userCode|userName)"\s*:\s*"(\d{7,10})"/);
              if (m) userCode = m[1];
              else if (/^\d{7,10}$/.test(v.replace(/^"|"$/g, ''))) userCode = v.replace(/^"|"$/g, '');
            }
          }
        };

        scanStorage(localStorage);
        scanStorage(sessionStorage);

        if (!userCode && token && token.split('.').length === 3) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            const cand = payload.UserName || payload.UserCode || payload.unique_name || payload.sub || '';
            if (/^\d{7,10}$/.test(String(cand))) userCode = String(cand);
          } catch (e) {}
        }

        if (!userCode) {
          const bodyMatch = document.body.innerText.match(/20\d{6,7}/);
          if (bodyMatch) userCode = bodyMatch[0];
        }
        if (!userCode) {
          userCode = prompt('Nhập MSSV của bạn:', '') || '';
        }
        if (!userCode) throw new Error('Không xác định được MSSV.');

        let semester = '';
        document.querySelectorAll('select, input, span, div').forEach(function (el) {
          if (semester) return;
          const val = (el.value || el.textContent || '').trim();
          if (/^20\d{2}-[123]$/.test(val)) semester = val;
        });
        if (!semester) {
          const mSem = document.body.innerText.match(/(20\d{2})[.-]([123])/);
          if (mSem) semester = mSem[1] + '-' + mSem[2];
        }
        semester = prompt('Xác nhận học kỳ cần tối ưu (VD: 2026-1):', semester || '2026-1');
        if (!semester) {
          box.remove();
          return;
        }

        const headers = { 'Content-Type': 'application/json' };
        if (token) {
          headers['Authorization'] = token.indexOf('Bearer') === 0 ? token : 'Bearer ' + token;
        }

        const postReadApi = async function (path, payload) {
          const res = await fetch(path, {
            method: 'POST',
            credentials: 'include',
            headers: headers,
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error('HTTP ' + res.status + ' tại ' + path);
          return await res.json();
        };

        setMsg('1/3: Đang tải khung tiêu chí (' + userCode + ' • ' + semester + ')...');
        const criteriaRes = await postReadApi('/CTSV/Criteria/GetCriteriaTypeDetails', {
          UserCode: userCode,
          UserName: userCode,
          Semester: semester,
        });

        if (!criteriaRes || !criteriaRes.CriteriaTypeDetailsLst) {
          throw new Error('Không tải được khung tiêu chí. Hãy kiểm tra lại trạng thái đăng nhập iCTSV.');
        }

        setMsg('2/3: Đang tải toàn bộ danh sách hoạt động...');
        let allActivities = [];
        let page = 1;
        let totalPages = 1;
        do {
          const actRes = await postReadApi('/CTSV/Activity/GetActivityByUser', {
            UserCode: userCode,
            UserName: userCode,
            Search: '',
            NumberRow: 50,
            PageNumber: page,
          });
          if (actRes && Array.isArray(actRes.Activities)) {
            allActivities = allActivities.concat(actRes.Activities);
            totalPages = actRes.NumberPage || 1;
          }
          page++;
        } while (page <= totalPages);

        const actMap = new Map();
        allActivities.forEach(function (a) {
          actMap.set(a.AId, {
            AId: a.AId,
            AName: a.AName,
            AType: a.AType,
            UAStatus: a.UAStatus,
            StartTime: a.StartTime,
            FinishTime: a.FinishTime,
          });
        });

        const allCIds = [];
        criteriaRes.CriteriaTypeDetailsLst.forEach(function (ct) {
          (ct.CriteriaGroupDetailsLst || []).forEach(function (cg) {
            (cg.UserCriteriaDetailsLst || []).forEach(function (uc) {
              allCIds.push(uc.CId);
            });
          });
        });

        const cidToAIds = {};
        const batchSize = 8;
        for (let i = 0; i < allCIds.length; i += batchSize) {
          const batch = allCIds.slice(i, i + batchSize);
          setMsg('3/3: Đang đối chiếu tiêu chí (' + Math.min(i + batchSize, allCIds.length) + '/' + allCIds.length + ')...');
          await Promise.all(
            batch.map(async function (cid) {
              const r = await postReadApi('/CTSV/Activity/GetActivityByCId', {
                UserCode: userCode,
                UserName: userCode,
                Signature: '',
                Search: '',
                NumberRow: 200,
                PageNumber: 1,
                CId: cid,
              });
              if (r && Array.isArray(r.Activities)) {
                cidToAIds[cid] = r.Activities.map(function (x) { return x.AId; });
                r.Activities.forEach(function (x) {
                  if (!actMap.has(x.AId)) {
                    actMap.set(x.AId, {
                      AId: x.AId,
                      AName: x.AName,
                      AType: x.AType,
                      UAStatus: x.UAStatus,
                      StartTime: x.StartTime,
                      FinishTime: x.FinishTime,
                    });
                  }
                });
              } else {
                cidToAIds[cid] = [];
              }
            })
          );
        }

        const exportData = {
          semester: semester,
          criteriaTypes: criteriaRes.CriteriaTypeDetailsLst,
          activities: Array.from(actMap.values()),
          cidToAIds: cidToAIds,
        };

        const jsonStr = JSON.stringify(exportData);
        const bytes = new TextEncoder().encode(jsonStr);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const finalUrl = APP_URL + '#data=' + b64;

        setMsg('Quét thành công ' + allCIds.length + ' tiêu chí! Bấm nút bên dưới để mở kết quả:');
        const actionsDiv = document.getElementById('liem-ctsv-actions');
        actionsDiv.style.display = 'flex';
        actionsDiv.innerHTML =
          '<a href="' + finalUrl + '" target="_blank" rel="noopener" ' +
          'style="background:#b91c1c;color:#fffdf9;padding:8px 12px;border-radius:5px;text-decoration:none;font-weight:700;font-size:13px;">' +
          'Mở kết quả LiemCTSV ↗</a>' +
          '<button id="liem-ctsv-copy" ' +
          'style="background:#faf7f2;color:#1c1917;border:1px solid #dfd6c7;padding:8px 12px;border-radius:5px;cursor:pointer;font-weight:600;font-size:13px;">' +
          'Copy JSON</button>';

        document.getElementById('liem-ctsv-copy').onclick = function () {
          navigator.clipboard.writeText(jsonStr).then(function () {
            document.getElementById('liem-ctsv-copy').textContent = 'Đã copy JSON ✓';
          });
        };

        window.open(finalUrl, '_blank');
      } catch (err) {
        setMsg('Lỗi: ' + err.message);
      }
    };

    const appUrl = targetAppUrl || window.location.origin + window.location.pathname;
    const minifiedFn = scraperRoutine.toString().replace(/\s+/g, ' ');
    return 'javascript:(' + minifiedFn + ')(' + JSON.stringify(appUrl) + ');';
  }

  function decodeHashData(hash) {
    if (!hash || !hash.startsWith('#data=')) return null;
    try {
      let b64 = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const jsonStr = new TextDecoder().decode(bytes);
      return JSON.parse(jsonStr);
    } catch (e) {
      alert('LiemCTSV - Không thể giải mã dữ liệu từ URL: ' + e.message);
      return null;
    }
  }

  return {
    buildBookmarkletUrl,
    decodeHashData,
  };
})();
