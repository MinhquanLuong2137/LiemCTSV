/**
 * LiemCTSV - Module Thuật toán Tính điểm & Tối ưu hóa (optimizer.js v6)
 * ---------------------------------------------------------------------
 * File này độc lập hoàn toàn với giao diện và phần cào dữ liệu.
 * Lọc chính xác hoạt động thuộc khung tiêu chí của học kỳ đang xét,
 * tránh lẫn hoạt động tồn đọng từ các học kỳ trước.
 */

window.LiemOptimizer = (function () {
  const MAX_TOTAL_SCORE = 100;
  const APPROVED_STATUS = 2; // UAStatus === 2: Hoạt động đã được duyệt minh chứng

  function evaluateScore(typeNodes, assignMap, origCIdByAId) {
    let total = 0;
    let keptCount = 0;

    for (let i = 0; i < typeNodes.length; i++) {
      const t = typeNodes[i];
      let tSum = 0;

      for (let j = 0; j < t.groups.length; j++) {
        const g = t.groups[j];
        let gSum = 0;

        for (let k = 0; k < g.leaves.length; k++) {
          const c = g.leaves[k];
          if (assignMap.has(c.cid)) {
            gSum += c.maxPoint;
            if (origCIdByAId.get(assignMap.get(c.cid)) === c.cid) {
              keptCount++;
            }
          }
        }
        tSum += Math.min(g.maxPoint, gSum);
      }
      total += Math.min(t.maxPoint, tSum);
    }

    total = Math.min(MAX_TOTAL_SCORE, total);

    // Hàm mục tiêu: Điểm tổng cao nhất -> giữ nguyên vị trí cũ nhiều nhất -> dùng ít hoạt động dư thừa nhất
    const objective = total * 10000 + keptCount * 10 - assignMap.size;
    return { total, objective };
  }

  function getSemesterEligibleMap(dataset) {
    const types = dataset.criteriaTypes || [];
    const cidToAIds = dataset.cidToAIds || {};
    const aidToCriteria = new Map();

    types.forEach((ct) => {
      (ct.CriteriaGroupDetailsLst || []).forEach((cg) => {
        (cg.UserCriteriaDetailsLst || []).forEach((uc) => {
          const cInfo = {
            cid: uc.CId,
            cname: uc.CName,
            maxPoint: uc.CMaxPoint,
            cgname: cg.CGName,
            cgMax: cg.CGMaxPoint,
            ctname: ct.CTName,
            ctMax: ct.CTMaxPoint,
          };
          const linked = new Set(cidToAIds[uc.CId] || []);
          (uc.UserCriteriaActivityLst || []).forEach((x) => linked.add(x.AId));

          linked.forEach((aid) => {
            if (!aidToCriteria.has(aid)) aidToCriteria.set(aid, []);
            aidToCriteria.get(aid).push(cInfo);
          });
        });
      });
    });

    return aidToCriteria;
  }

  function solveOptimization(dataset, extraSimAIds = new Set()) {
    const types = dataset.criteriaTypes || [];
    const activities = dataset.activities || [];
    const cidToAIds = dataset.cidToAIds || {};
    const aidToCriteria = getSemesterEligibleMap(dataset);

    const validActMap = new Map();
    activities.forEach((a) => {
      if (a.UAStatus === APPROVED_STATUS || extraSimAIds.has(a.AId)) {
        validActMap.set(a.AId, a);
      }
    });

    const origAssignByCId = new Map();
    const origCIdByAId = new Map();
    let origTotalScore = 0;

    types.forEach((ct) => {
      let ctSum = 0;
      (ct.CriteriaGroupDetailsLst || []).forEach((cg) => {
        let cgSum = 0;
        (cg.UserCriteriaDetailsLst || []).forEach((uc) => {
          const assigned = (uc.UserCriteriaActivityLst || []).map((x) => {
            if (!validActMap.has(x.AId)) {
              validActMap.set(x.AId, {
                AId: x.AId,
                AName: x.AName || `Hoạt động #${x.AId}`,
                UAStatus: APPROVED_STATUS,
              });
            }
            return x.AId;
          });
          origAssignByCId.set(uc.CId, assigned);
          assigned.forEach((aid) => origCIdByAId.set(aid, uc.CId));

          const pts = assigned.length > 0 ? uc.CMaxPoint : uc.UCPoint || 0;
          cgSum += Math.min(uc.CMaxPoint, pts);
        });
        ctSum += Math.min(cg.CGMaxPoint, cgSum);
      });
      origTotalScore += Math.min(ct.CTMaxPoint, ctSum);
    });
    origTotalScore = Math.min(MAX_TOTAL_SCORE, origTotalScore);

    const criteriaList = [];
    const typeNodes = types.map((ct, tIdx) => {
      const groups = (ct.CriteriaGroupDetailsLst || []).map((cg, gIdx) => {
        const leaves = (cg.UserCriteriaDetailsLst || []).map((uc) => {
          const eligibleSet = new Set(cidToAIds[uc.CId] || []);
          (origAssignByCId.get(uc.CId) || []).forEach((aid) => eligibleSet.add(aid));

          const availActs = Array.from(eligibleSet).filter((aid) => validActMap.has(aid));
          const node = {
            cid: uc.CId,
            cname: uc.CName,
            maxPoint: uc.CMaxPoint,
            tIdx,
            gIdx,
            availActs,
          };
          criteriaList.push(node);
          return node;
        });
        return {
          cgid: cg.CGId,
          cgname: cg.CGName,
          maxPoint: cg.CGMaxPoint,
          leaves,
        };
      });
      return {
        ctid: ct.CTId,
        ctname: ct.CTName,
        maxPoint: ct.CTMaxPoint,
        groups,
      };
    });

    const actDegree = new Map();
    criteriaList.forEach((c) => {
      c.availActs.forEach((aid) => {
        actDegree.set(aid, (actDegree.get(aid) || 0) + 1);
      });
    });

    criteriaList.forEach((c) => {
      c.availActs.sort((a, b) => {
        const aOrig = origCIdByAId.get(a) === c.cid ? 0 : 1;
        const bOrig = origCIdByAId.get(b) === c.cid ? 0 : 1;
        if (aOrig !== bOrig) return aOrig - bOrig;
        return (actDegree.get(a) || 99) - (actDegree.get(b) || 99);
      });
    });

    const activeCriteria = criteriaList.filter((c) => c.availActs.length > 0);
    activeCriteria.sort(
      (a, b) => a.tIdx - b.tIdx || a.gIdx - b.gIdx || b.maxPoint - a.maxPoint
    );

    const suffixUpperBound = new Array(activeCriteria.length + 1).fill(0);
    for (let i = activeCriteria.length - 1; i >= 0; i--) {
      const tCap = new Map();
      const gCap = new Map();
      for (let j = i; j < activeCriteria.length; j++) {
        const c = activeCriteria[j];
        const gKey = `${c.tIdx}_${c.gIdx}`;
        const gMax = typeNodes[c.tIdx].groups[c.gIdx].maxPoint;
        gCap.set(gKey, Math.min(gMax, (gCap.get(gKey) || 0) + c.maxPoint));
      }
      gCap.forEach((val, gKey) => {
        const tIdx = Number(gKey.split('_')[0]);
        const tMax = typeNodes[tIdx].maxPoint;
        tCap.set(tIdx, Math.min(tMax, (tCap.get(tIdx) || 0) + val));
      });
      let sum = 0;
      tCap.forEach((v) => (sum += v));
      suffixUpperBound[i] = sum;
    }

    const usedActs = new Set();
    const currentAssign = new Map();

    activeCriteria.forEach((c) => {
      const origList = origAssignByCId.get(c.cid) || [];
      const validOrig = origList.find((aid) => validActMap.has(aid) && !usedActs.has(aid));
      if (validOrig !== undefined) {
        usedActs.add(validOrig);
        currentAssign.set(c.cid, validOrig);
      }
    });

    const initEval = evaluateScore(typeNodes, currentAssign, origCIdByAId);
    let bestScore = initEval.total;
    let bestObjective = initEval.objective;
    let bestAssign = new Map(currentAssign);

    usedActs.clear();
    currentAssign.clear();

    const typePts = new Array(typeNodes.length).fill(0);
    const groupPts = typeNodes.map((t) => new Array(t.groups.length).fill(0));

    function dfs(idx, accScore) {
      if (accScore + suffixUpperBound[idx] < bestScore) return;

      if (idx === activeCriteria.length) {
        const { total, objective } = evaluateScore(typeNodes, currentAssign, origCIdByAId);
        if (objective > bestObjective) {
          bestObjective = objective;
          bestScore = total;
          bestAssign = new Map(currentAssign);
        }
        return;
      }

      const c = activeCriteria[idx];
      const tNode = typeNodes[c.tIdx];
      const gNode = tNode.groups[c.gIdx];
      const curT = typePts[c.tIdx];
      const curG = groupPts[c.tIdx][c.gIdx];

      if (curT < tNode.maxPoint && curG < gNode.maxPoint) {
        for (const aid of c.availActs) {
          if (usedActs.has(aid)) continue;

          const newG = Math.min(gNode.maxPoint, curG + c.maxPoint);
          const deltaG = newG - curG;
          const newT = Math.min(tNode.maxPoint, curT + deltaG);
          const deltaT = newT - curT;

          if (deltaT > 0) {
            usedActs.add(aid);
            currentAssign.set(c.cid, aid);
            typePts[c.tIdx] = newT;
            groupPts[c.tIdx][c.gIdx] = newG;

            dfs(idx + 1, accScore + deltaT);

            groupPts[c.tIdx][c.gIdx] = curG;
            typePts[c.tIdx] = curT;
            currentAssign.delete(c.cid);
            usedActs.delete(aid);
          }
        }
      }

      dfs(idx + 1, accScore);
    }

    dfs(0, 0);

    // Đếm riêng hoạt động thuộc phạm vi học kỳ này để hiển thị chính xác
    let semesterApprovedCount = 0;
    let semesterTotalCount = 0;
    activities.forEach((a) => {
      if (aidToCriteria.has(a.AId)) {
        semesterTotalCount++;
        if (a.UAStatus === APPROVED_STATUS) semesterApprovedCount++;
      }
    });

    return {
      origTotalScore,
      bestScore,
      bestAssign,
      origAssignByCId,
      origCIdByAId,
      typeNodes,
      validActMap,
      criteriaList,
      aidToCriteria,
      semesterApprovedCount,
      semesterTotalCount,
    };
  }

  function getDemoData() {
    return {
      semester: '2026-1 (Mẫu thử đầy đủ)',
      criteriaTypes: [
        {
          CTId: 6,
          CTName: 'I. Chấp hành pháp luật và nội quy, quy chế của nhà trường',
          CTMaxPoint: 25,
          CriteriaGroupDetailsLst: [
            {
              CGId: 17,
              CGName: '1. Chấp hành các quy định của pháp luật đối với công dân',
              CGMaxPoint: 15,
              UserCriteriaDetailsLst: [
                { CId: 114, CName: 'Hiểu biết và chấp hành pháp luật Nhà nước, nơi cư trú', CMaxPoint: 6, UserCriteriaActivityLst: [{ AId: 15931 }] },
                { CId: 116, CName: 'Khai báo thông tin liên lạc và nơi cư trú', CMaxPoint: 4, UserCriteriaActivityLst: [{ AId: 15879 }] },
              ],
            },
            {
              CGId: 18,
              CGName: '2. Chấp hành nội quy, quy chế của Đại học',
              CGMaxPoint: 15,
              UserCriteriaDetailsLst: [
                { CId: 117, CName: 'Tham gia Họp lớp thường kỳ do Trường/Khoa tổ chức', CMaxPoint: 6, UserCriteriaActivityLst: [{ AId: 15933 }] },
                { CId: 118, CName: 'Nắm vững quy định và quy chế của nhà trường', CMaxPoint: 6, UserCriteriaActivityLst: [{ AId: 15963 }] },
              ],
            },
          ],
        },
        {
          CTId: 7,
          CTName: 'II. Trách nhiệm, tinh thần và thái độ trong học tập',
          CTMaxPoint: 20,
          CriteriaGroupDetailsLst: [
            {
              CGId: 19,
              CGName: '1. Trách nhiệm và thái độ tham gia hoạt động học tập',
              CGMaxPoint: 15,
              UserCriteriaDetailsLst: [
                { CId: 120, CName: 'Có kế hoạch học tập và rèn luyện phù hợp', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15886 }] },
                { CId: 123, CName: 'Tham gia hoạt động hướng nghiệp, tìm kiếm việc làm', CMaxPoint: 3, UserCriteriaActivityLst: [] },
                { CId: 125, CName: 'Chủ động xây dựng và cập nhật Portfolio cá nhân', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15921 }] },
              ],
            },
          ],
        },
        {
          CTId: 8,
          CTName: 'III. Hoạt động chính trị - xã hội, văn hóa, thể thao',
          CTMaxPoint: 20,
          CriteriaGroupDetailsLst: [
            {
              CGId: 22,
              CGName: '1. Rèn luyện về chính trị, xã hội, văn hóa, thể thao',
              CGMaxPoint: 15,
              UserCriteriaDetailsLst: [
                { CId: 134, CName: 'Tham gia cổ vũ các hoạt động phong trào văn hóa, thể thao', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15913 }] },
                { CId: 136, CName: 'Tham gia các cuộc thi/sự kiện văn hóa, văn nghệ', CMaxPoint: 6, UserCriteriaActivityLst: [] },
                { CId: 137, CName: 'Tham gia các giải thể thao chính thức', CMaxPoint: 6, UserCriteriaActivityLst: [{ AId: 15880 }] },
              ],
            },
            {
              CGId: 23,
              CGName: '2. Hoạt động công ích, tình nguyện, công tác xã hội',
              CGMaxPoint: 12,
              UserCriteriaDetailsLst: [
                { CId: 140, CName: 'Tham gia hoạt động khảo sát thông tin do Đại học thực hiện', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15891 }] },
                { CId: 143, CName: 'Tham gia hiến máu nhân đạo', CMaxPoint: 6, UserCriteriaActivityLst: [] },
                { CId: 144, CName: 'Tìm hiểu bản sắc văn hóa dân tộc, văn hóa trường học', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15899 }] },
              ],
            },
            {
              CGId: 24,
              CGName: '3. Tuyên truyền, phòng chống tội phạm và tệ nạn xã hội',
              CGMaxPoint: 6,
              UserCriteriaDetailsLst: [
                { CId: 146, CName: 'Tham gia bảo vệ cảnh quan, môi trường, nếp sống văn minh', CMaxPoint: 4, UserCriteriaActivityLst: [{ AId: 16014 }] },
              ],
            },
          ],
        },
        {
          CTId: 9,
          CTName: 'IV. Điểm ý thức công dân trong quan hệ cộng đồng',
          CTMaxPoint: 15,
          CriteriaGroupDetailsLst: [
            {
              CGId: 25,
              CGName: '1. Tuyên truyền chủ trương, chính sách, pháp luật',
              CGMaxPoint: 12,
              UserCriteriaDetailsLst: [
                { CId: 149, CName: 'Hành động tích cực trên không gian mạng', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15887 }] },
                { CId: 150, CName: 'Tuyên truyền đường lối Đảng, pháp luật Nhà nước', CMaxPoint: 3, UserCriteriaActivityLst: [{ AId: 15937 }] },
                { CId: 151, CName: 'Phổ biến chủ trương của Đảng, chính sách, pháp luật Nhà nước', CMaxPoint: 4, UserCriteriaActivityLst: [{ AId: 15882 }] },
                { CId: 153, CName: 'Xây dựng tốt hình ảnh SV Bách khoa với doanh nghiệp', CMaxPoint: 4, UserCriteriaActivityLst: [{ AId: 15969 }] },
              ],
            },
          ],
        },
        {
          CTId: 10,
          CTName: 'V. Công tác cán bộ lớp, đoàn thể, thành tích xuất sắc',
          CTMaxPoint: 20,
          CriteriaGroupDetailsLst: [
            {
              CGId: 29,
              CGName: '1. Thành tích học tập, NCKH, khởi nghiệp',
              CGMaxPoint: 15,
              UserCriteriaDetailsLst: [
                { CId: 171, CName: 'Đạt học tập Giỏi (GPA >= 3.2), rèn luyện Tốt kỳ trước', CMaxPoint: 4, UserCriteriaActivityLst: [{ AId: 15941 }] },
              ],
            },
          ],
        },
      ],
      activities: [
        { AId: 15931, AName: 'Cuộc thi tìm hiểu pháp luật kỳ 2026.1', UAStatus: 2 },
        { AId: 15879, AName: 'Khai báo nơi tạm trú/thường trú kỳ 2026.1', UAStatus: 2 },
        { AId: 15933, AName: 'Họp lớp kỳ 2026.1', UAStatus: 2 },
        { AId: 15963, AName: 'Kiểm tra quy chế K71 và kỳ 2026.1', UAStatus: 2 },
        { AId: 15886, AName: 'Xây dựng kế hoạch học tập phù hợp kỳ 2026.1', UAStatus: 2 },
        { AId: 15921, AName: '[2026.1] Chủ động xây dựng Lộ trình học tập và Portfolio cá nhân', UAStatus: 2 },
        { AId: 15913, AName: 'Sinh viên tham gia ngày hội Hust Club Day và Chào tân SV K71', UAStatus: 2 },
        { AId: 15880, AName: 'Giải chạy “10000 bước chân vì sức khoẻ mỗi ngày” lần thứ 12', UAStatus: 2 },
        { AId: 15891, AName: 'Khảo sát trực tuyến điều tra DLXH', UAStatus: 2 },
        { AId: 15899, AName: 'Lễ khai mạc Festival Ngày hội xe điện & Green voice', UAStatus: 2 },
        { AId: 15882, AName: '[2026.1] Sinh viên tích cực sử dụng phương tiện giao thông công cộng', UAStatus: 2 },
        { AId: 15887, AName: '2026.1. MỖI NGÀY HIỂU THÊM – MỖI BƯỚC VỮNG HƠN', UAStatus: 2 },
        { AId: 15937, AName: 'Hoàn thành 2 cuộc thi Nghị quyết Đại hội XIV & Đoàn XIII', UAStatus: 2 },
        { AId: 15969, AName: 'SEKISHO JOB FAIR 2026', UAStatus: 2 },
        { AId: 15941, AName: 'Sinh viên đạt kết quả học tập Giỏi, rèn luyện Tốt kỳ 2025.2', UAStatus: 2 },
        { AId: 16014, AName: 'Hướng dẫn lái xe an toàn kết hợp Yamaha Campus Tour 2026', UAStatus: 2 },
        { AId: 16040, AName: 'Ngày hội hướng nghiệp Career Day 2026 (Chờ duyệt)', UAStatus: 1 },
        { AId: 16044, AName: 'Hiến máu nhân đạo tại phường Vĩnh Tuy (Chờ duyệt)', UAStatus: 1 },
      ],
      cidToAIds: {
        114: [15931],
        116: [15879],
        117: [15933],
        118: [15963],
        120: [15886],
        123: [15969, 16040],
        125: [15921],
        134: [15913],
        136: [16014],
        137: [15880],
        140: [15891],
        143: [16044],
        144: [15899],
        146: [16014, 15882],
        149: [15887],
        150: [15937],
        151: [15882],
        153: [15969, 16040],
        171: [15941],
      },
    };
  }

  return {
    solveOptimization,
    getSemesterEligibleMap,
    getDemoData,
  };
})();
