/**
 * LiemCTSV - Module Cào dữ liệu Chỉ đọc từ iCTSV (scraper.js)
 * ------------------------------------------------------------
 * Chỉ thực hiện các yêu cầu GET/POST đọc dữ liệu (GetCriteriaTypeDetails,
 * GetActivityByUser, GetActivityByCId). Không ghi/sửa/xóa bất kỳ dữ liệu nào
 * trên hệ thống ctsv.hust.edu.vn.
 */

window.LiemScraper = (function () {
  function buildBookmarkletUrl(targetAppUrl) {
    const scraperRoutine = async function (APP_URL) {
      if (!location.hostname.includes('ctsv.hust.edu.vn')) {
        alert('Vui lòng mở trang ctsv.hust.edu.vn (mục Điểm rèn luyện) trước khi bấm dấu trang LiemCTSV!');
        return;
      }

      // Khung thông báo tối giản đỏ - trắng ngà, không đổ bóng
      const box = document.createElement('div');
      box.style.cssText =
        'position:fixed;top:16px;right:16px;z-index:999999;background:#fffdf9;color:#1c1917;' +
        'border:2px solid #b91c1c;padding:14px 18px;border-radius:6px;font-family:sans-serif;' +
        'font-size:13.5px;max-width:340px;box-shadow:none;';
      box.innerHTML =
        '<div style="font-weight:800;color:#b91c1c;">LiemCTSV • Đang quét dữ liệu</div>' +
        '<div id="liem-ctsv-msg" style="margin-top:6px;color:#57534e;">Đang nhận diện phiên đăng nhập...</div>';
      document.body.appendChild(box);

      const setMsg = (t) => {
        const el = document.getElementById('liem-ctsv-msg');
        if (el) el.textContent = t;
      };

      try {
        let userCode = '';
        let token = '';

        const scanStorage = (store) => {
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

        if (!userCode) {
          const bodyMatch = document.body.innerText.match(/\b20\d{6,7}\b/);
          if (bodyMatch) userCode = bodyMatch[0];
        }
        if (!userCode) {
          userCode = prompt('Nhập MSSV của bạn:', '') || '';
        }
        if (!userCode) throw new Error('Không xác định được MSSV.');

        let semester = '';
        document.querySelectorAll('select, input, span, div').forEach((el) => {
          if (semester) return;
          const val = (el.value || el.textContent || '').trim();
          if (/^20\d{2}-[123]$/.test(val)) semester = val;
        });
        if (!semester) {
          const mSem = document.body.innerText.match(/\b(20\d{2})[.-]([123])\b/);
          if (mSem) semester = `${mSem[1]}-${mSem[2]}`;
        }
        semester = prompt('Xác nhận học kỳ cần tối ưu (VD: 2026-1):', semester || '2026-1');
        if (!semester) throw new Error('Đã hủy thao tác.');

        const headers = { 'Content-Type': 'application/json' };
        if (token) {
          headers['Authorization'] = token.startsWith('Bearer') ? token : `Bearer ${token}`;
        }

        const postReadApi = async (path, payload) => {
          const res = await fetch(path, {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify(payload),
          });
          return await res.json();
        };

        setMsg('1/3: Đang tải khung tiêu chí điểm rèn luyện...');
        const criteriaRes = await postReadApi('/CTSV/Criteria/GetCriteriaTypeDetails', {
          UserCode: userCode,
          UserName: userCode,
          Semester: semester,
        });

        if (!criteriaRes || !criteriaRes.CriteriaTypeDetailsLst) {
          throw new Error('Không tải được khung tiêu chí. Hãy đảm bảo bạn đang đăng nhập iCTSV.');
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
        allActivities.forEach((a) =>
          actMap.set(a.AId, {
            AId: a.AId,
            AName: a.AName,
            AType: a.AType,
            UAStatus: a.UAStatus,
            StartTime: a.StartTime,
            FinishTime: a.FinishTime,
          })
        );

        const allCIds = [];
        criteriaRes.CriteriaTypeDetailsLst.forEach((ct) => {
          (ct.CriteriaGroupDetailsLst || []).forEach((cg) => {
            (cg.UserCriteriaDetailsLst || []).forEach((uc) => {
              allCIds.push(uc.CId);
            });
          });
        });

        const cidToAIds = {};
        const batchSize = 8;
        for (let i = 0; i < allCIds.length; i += batchSize) {
          const batch = allCIds.slice(i, i + batchSize);
          setMsg(`3/3: Đang đối chiếu tiêu chí (${Math.min(i + batchSize, allCIds.length)}/${allCIds.length})...`);
          await Promise.all(
            batch.map(async (cid) => {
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
                cidToAIds[cid] = r.Activities.map((x) => x.AId);
                r.Activities.forEach((x) => {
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
          semester,
          criteriaTypes: criteriaRes.CriteriaTypeDetailsLst,
          activities: Array.from(actMap.values()),
          cidToAIds,
        };

        const jsonStr = JSON.stringify(exportData);
        const bytes = new TextEncoder().encode(jsonStr);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

        try {
          await navigator.clipboard.writeText(jsonStr);
        } catch (_) {}

        setMsg('Hoàn tất! Đang mở LiemCTSV...');
        window.open(`${APP_URL}#data=${b64}`, '_blank');
        setTimeout(() => box.remove(), 2200);
      } catch (err) {
        alert('LiemCTSV - Lỗi quét dữ liệu: ' + err.message);
        box.remove();
      }
    };

    const appUrl = targetAppUrl || window.location.origin + window.location.pathname;
    return `javascript:(${scraperRoutine.toString()})(${JSON.stringify(appUrl)});`;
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
