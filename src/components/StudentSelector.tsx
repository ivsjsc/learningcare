import React, { ReactNode } from 'react';

interface StudentSelectorProps {
  students: Array<{
    studentId: string;
    studentName: string | null;
    studentCode: string | null;
    className?: string | null;
  }>;
  selectedId: string;
  onSelect: (studentId: string) => void;
}

export function StudentSelector({ students, selectedId, onSelect }: StudentSelectorProps) {
  if (students.length <= 1) return null;

  return (
    <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
      {students.map((s) => (
        <button
          key={s.studentId}
          onClick={() => onSelect(s.studentId)}
          className={`spark-btn ${s.studentId === selectedId ? 'spark-btn-primary' : 'spark-btn-ghost'} spark-btn-sm`}
          style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          type="button"
        >
          {s.studentName}
        </button>
      ))}
    </div>
  );
}
