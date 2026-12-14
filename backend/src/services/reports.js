const { withTransaction } = require('./locking');
const { readGradebook } = require('./grades');
const { summarize } = require('./gradeMath');
const { buildXlsx } = require('../utils/xlsx');

const PUBLICATION_STATE_LABELS = {
  UNPUBLISHED: 'Chưa công bố',
  PUBLISHED: 'Đã công bố',
  CHANGED: 'Bản nháp mới chưa công bố',
};

function formatPublicationState(state) {
  return PUBLICATION_STATE_LABELS[state] || 'Chưa công bố';
}

function formatResultLabel(passed) {
  if (passed === true) return 'Đạt';
  if (passed === false) return 'Chưa đạt';
  return 'Chưa có điểm';
}

function getStats(actor, id) {
  return withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    const gradebook = await readGradebook(tx, actor, id);
    const grouped = await tx.attendance.groupBy({
      by: ['status'],
      where: {
        classId: id,
        enrollment: { withdrawnAt: null },
      },
      _count: { _all: true },
    });
    const attendance = { present: 0, absent: 0, excused: 0 };
    for (const item of grouped) {
      if (item.status === 'PRESENT') attendance.present = item._count._all;
      else if (item.status === 'ABSENT') attendance.absent = item._count._all;
      else if (item.status === 'EXCUSED') attendance.excused = item._count._all;
    }
    const summary = summarize(gradebook.rows);
    return {
      stats: {
        ...summary,
        attendance,
      },
      rows: gradebook.rows,
    };
  });
}

async function exportGrades(actor, id) {
  const gradebook = await withTransaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`;
    return readGradebook(tx, actor, id);
  });

  const statusLabel = formatPublicationState(gradebook.publicationState);
  const header = [
    'Mã sinh viên',
    'Họ và tên',
    ...gradebook.components.map((component) => `${component.name} (${component.weight}%)`),
    'Tổng kết',
    'Kết quả',
    'Trạng thái công bố',
  ];

  const rows = gradebook.rows.map((row) => {
    const detailById = new Map(row.details.map((detail) => [detail.componentId, detail.value]));
    return [
      row.student.code,
      row.student.fullName,
      ...gradebook.components.map((component) => (
        detailById.has(component.id) ? detailById.get(component.id) : null
      )),
      row.finalScore,
      formatResultLabel(row.passed),
      statusLabel,
    ];
  });

  return buildXlsx({
    sheetName: 'Bảng điểm',
    header,
    rows,
  });
}

module.exports = { getStats, exportGrades };
