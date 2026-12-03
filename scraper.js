/**
 * LiemCTSV - Module Quét dữ liệu Chỉ đọc từ iCTSV (scraper.js v5)
 * ----------------------------------------------------------------
 * Chỉ gọi các API đọc dữ liệu (GetCriteriaTypeDetails, GetActivityByUser,
 * GetActivityByCId). Tuyệt đối không ghi/sửa/xóa dữ liệu trên iCTSV.
 */

window.LiemScraper = (function () {
  function buildBookmarkletUrl(targetAppUrl) {
    const scraperRoutine = async function (APP_URL) {
      if (!location.hostname.includes('ctsv.hust.edu.vn')) {
        alert('Vui lòng mở trang ctsv.hust.edu.vn (mục Điểm rèn luyện) trước khi chạy LiemCTSV!');
        return;
      }

      const oldBox = document.getElementById('liem-ctsv-overlay');
      if (oldBox) oldBox.remove();

      const box = document.createElement('div');
      box.id = 'liem-ctsv-overlay';
      box.style.cssText =
        'position:fixed;top:16px;right:16px;z-index:2147483647;background:#fffdf9;color:#1c1917;' +
        'border:2px solid #b91c1c;padding:14px 18px;border-radius:6px;font-family:sans-serif;' +
        'font-size:13.5px;width:370px;line-height:1.5;';
      box.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-weight:800;color:#b91c1c;">LiemCTSV • Quét dữ liệu (v5)</span>' +
        '<button id="liem-ctsv-close" style="border:none;background:none;color:#57534e;font-weight:700;cursor:pointer;font-size:15px;">✕</button>' +
        '</div>' +
        '<div id="liem-ctsv-msg" style="margin-top:8px;color:#1c1917;">Đang nhận diện phiên đăng nhập...</div>' +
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
        let signature = '';
        let extraAuthFields = {};

        const extractFromObj = function (obj) {
          if (!obj || typeof obj !== 'object') return;
          for (const k in obj) {
            if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
            const val = obj[k];
            const kl = k.toLowerCase();
            if (!userCode && (kl === 'usercode' || kl === 'username' || kl === 'mssv')) {
              const s = String(val || '').trim();
              if (/^20\d{6,7}$/.test(s)) userCode = s;
            }
            if (!token && (kl === 'tokencode' || kl === 'token' || kl === 'accesstoken' || kl === 'access_token')) {
              if (typeof val === 'string' && val.length > 8) token = val;
            }
            if (!signature && kl === 'signature') {
              if (typeof val === 'string' && val.length > 0) signature = val;
            }
            if (val && typeof val === 'object') extractFromObj(val);
          }
        };

        const scanStorage = function (store) {
          for (let i = 0; i < store.length; i++) {
            const k = store.key(i) || '';
            const v = store.getItem(k) || '';
            const cleanV = v.replace(/^"|"$/g, '').trim();
            if (!token && k.toLowerCase().includes('token') && cleanV.length > 8) {
              token = cleanV;
            }
            if (!userCode && /^20\d{6,7}$/.test(cleanV)) {
              userCode = cleanV;
            }
            if (cleanV.startsWith('{') || cleanV.startsWith('[')) {
              try {
                extractFromObj(JSON.parse(cleanV));
              } catch (e) {}
            }
          }
        };

        scanStorage(localStorage);
        scanStorage(sessionStorage);

        if (!userCode && token && token.split('.').length === 3) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            extractFromObj(payload);
          } catch (e) {}
        }

        if (!userCode) {
          const bodyMatch = document.body.innerText.match(/\b20\d{6,7}\b/);
          if (bodyMatch) userCode = bodyMatch[0];
        }

        userCode = (prompt('Xác nhận MSSV của bạn:', userCode || '') || '').trim();
        if (!userCode) {
          box.remove();
          return;
        }

        let semester = '';
        document.querySelectorAll('select, input, span, div').forEach(function (el) {
          if (semester) return;
          const val = (el.value || el.textContent || '').trim();
          if (/^20\d{2}-[123]$/.test(val)) semester = val;
        });
        if (!semester) {
          const mSem = document.body.innerText.match(/\b(20\d{2})[.-]([123])\b/);
          if (mSem) semester = mSem[1] + '-' + mSem[2];
        }
        semester = (prompt('Xác nhận học kỳ cần tối ưu (VD: 2026-1):', semester || '2026-1') || '').trim();
        if (!semester) {
          box.remove();
          return;
        }

        let capturedHeaders = {};
        const buildHeaders = function () {
          const h = Object.assign({ 'Content-Type': 'application/json' }, capturedHeaders);
          if (token && !h['Authorization']) {
            h['Authorization'] = token.indexOf('Bearer') === 0 ? token : 'Bearer ' + token;
          }
          return h;
        };

        const postReadApi = async function (path, payload) {
          const basePayload = Object.assign(
            {
              UserCode: userCode,
              UserName: userCode,
              TokenCode: token || '',
              Token: token || '',
              Signature: signature || '',
            },
            extraAuthFields,
            payload
          );
          const res = await fetch(path, {
            method: 'POST',
            credentials: 'include',
            headers: buildHeaders(),
            body: JSON.stringify(basePayload),
          });
          if (!res.ok) throw new Error('HTTP ' + res.status + ' tại ' + path);
          return await res.json();
        };

        setMsg('1/3: Đang tải khung tiêu chí (' + userCode + ' • ' + semester + ')...');
        let criteriaRes = null;
        try {
          criteriaRes = await postReadApi('/CTSV/Criteria/GetCriteriaTypeDetails', {
            Semester: semester,
          });
        } catch (e) {
          criteriaRes = null;
        }

        if (!criteriaRes || !Array.isArray(criteriaRes.CriteriaTypeDetailsLst) || criteriaRes.CriteriaTypeDetailsLst.length === 0) {
          setMsg(
            'Cổng iCTSV cần bắt phiên xác thực trực tiếp: Hãy bấm đổi sang học kỳ khác rồi chọn lại "' +
              semester +
              '" ngay trên trang iCTSV này...'
          );

          criteriaRes = await new Promise(function (resolve, reject) {
            const timer = setTimeout(function () {
              cleanup();
              reject(new Error('Hết thời gian chờ (60s). Hãy thử bấm lại nút này và chọn lại học kỳ trên trang.'));
            }, 60000);

            const origOpen = XMLHttpRequest.prototype.open;
            const origSend = XMLHttpRequest.prototype.send;
            const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
            const origFetch = window.fetch;

            const cleanup = function () {
              clearTimeout(timer);
              XMLHttpRequest.prototype.open = origOpen;
              XMLHttpRequest.prototype.send = origSend;
              XMLHttpRequest.prototype.setRequestHeader = origSetHeader;
              window.fetch = origFetch;
            };

            const absorbReqMeta = function (rawBody, hdrs) {
              try {
                const parsed = typeof rawBody === 'string' ? JSON.parse(rawBody) : rawBody;
                if (parsed && typeof parsed === 'object') {
                  extraAuthFields = Object.assign({}, parsed);
                  delete extraAuthFields.Semester;
                  delete extraAuthFields.CId;
                  delete extraAuthFields.PageNumber;
                  delete extraAuthFields.NumberRow;
                  delete extraAuthFields.Search;
                  if (parsed.UserCode) userCode = parsed.UserCode;
                  if (parsed.TokenCode) token = parsed.TokenCode;
                  else if (parsed.Token) token = parsed.Token;
                  if (parsed.Signature) signature = parsed.Signature;
                }
              } catch (e) {}
              if (hdrs && typeof hdrs === 'object') {
                for (const hk in hdrs) {
                  if (hk.toLowerCase() === 'authorization') {
                    capturedHeaders['Authorization'] = hdrs[hk];
                  }
                }
              }
            };

            XMLHttpRequest.prototype.open = function (method, url) {
              this._liemUrl = String(url || '');
              this._liemHeaders = {};
              return origOpen.apply(this, arguments);
            };
            XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
              if (this._liemHeaders) this._liemHeaders[k] = v;
              return origSetHeader.apply(this, arguments);
            };
            XMLHttpRequest.prototype.send = function (body) {
              if (this._liemUrl && this._liemUrl.includes('GetCriteriaTypeDetails')) {
                absorbReqMeta(body, this._liemHeaders);
                this.addEventListener('load', function () {
                  try {
                    const data = JSON.parse(this.responseText);
                    if (data && Array.isArray(data.CriteriaTypeDetailsLst) && data.CriteriaTypeDetailsLst.length > 0) {
                      cleanup();
                      resolve(data);
                    }
                  } catch (e) {}
                });
              }
              return origSend.apply(this, arguments);
            };

            window.fetch = async function (input, init) {
              const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
              if (urlStr.includes('GetCriteriaTypeDetails') && init && init.body) {
                absorbReqMeta(init.body, init.headers);
              }
              const resp = await origFetch.apply(this, arguments);
              if (urlStr.includes('GetCriteriaTypeDetails')) {
                try {
                  const cloned = resp.clone();
                  const data = await cloned.json();
                  if (data && Array.isArray(data.CriteriaTypeDetailsLst) && data.CriteriaTypeDetailsLst.length > 0) {
                    cleanup();
                    resolve(data);
                  }
                } catch (e) {}
              }
              return resp;
            };
          });
        }

        setMsg('2/3: Đang tải toàn bộ danh sách hoạt động...');
        let allActivities = [];
        let page = 1;
        let totalPages = 1;
        do {
          const actRes = await postReadApi('/CTSV/Activity/GetActivityByUser', {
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

        if (allCIds.length === 0) {
          throw new Error('Danh sách tiêu chí vẫn trống (0 tiêu chí). Vui lòng thử lại.');
        }

        const cidToAIds = {};
        const batchSize = 8;
        for (let i = 0; i < allCIds.length; i += batchSize) {
          const batch = allCIds.slice(i, i + batchSize);
          setMsg('3/3: Đang đối chiếu tiêu chí (' + Math.min(i + batchSize, allCIds.length) + '/' + allCIds.length + ')...');
          await Promise.all(
            batch.map(async function (cid) {
              const r = await postReadApi('/CTSV/Activity/GetActivityByCId', {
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

        setMsg(
          'Quét xong ' +
            allCIds.length +
            ' tiêu chí & ' +
            actMap.size +
            ' hoạt động! Bấm nút bên dưới để mở:'
        );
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
    return 'javascript:void((' + minifiedFn + ')(' + JSON.stringify(appUrl) + '));';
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
