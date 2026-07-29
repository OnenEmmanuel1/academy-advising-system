const db = require('../config/db');

/**
 * Calculates grade points based on letter grade
 * A = 4.0, B = 3.0, C = 2.0, D = 1.0, F = 0.0
 */
function getGradePoint(grade) {
  if (!grade) return 0;
  const upperGrade = grade.toUpperCase().trim();
  switch (upperGrade) {
    case 'A': return 4.0;
    case 'B': return 3.0;
    case 'C': return 2.0;
    case 'D': return 1.0;
    case 'F': return 0.0;
    default: return 0.0;
  }
}

/**
 * Computes the GPA and CGPA for a student, along with credit progress.
 * GPA is calculated per semester, CGPA is the cumulative GPA.
 * Returns an object with CGPA, total credits earned, and semester breakdowns.
 */
async function computeAcademicProgress(studentId) {
  // Fetch all enrollments for this student
  const [enrollments] = await db.execute(
    `SELECT e.*, c.code, c.title, c.credit_units, c.is_core, s.academic_year, s.semester as semester_name 
     FROM enrollments e
     JOIN courses c ON e.course_id = c.id
     JOIN semesters s ON e.semester_id = s.id
     WHERE e.student_id = ?`,
    [studentId]
  );

  let totalEarnedCredits = 0;
  let totalGpUnits = 0; // Credit * Grade Point for CGPA
  let totalCgpaCredits = 0; // Credits counted towards CGPA calculation (completed/failed courses, i.e., non-null grade)
  
  const semesterMap = {};

  for (const e of enrollments) {
    const semKey = `${e.academic_year} - ${e.semester_name}`;
    if (!semesterMap[semKey]) {
      semesterMap[semKey] = {
        semester_id: e.semester_id,
        academic_year: e.academic_year,
        semester_name: e.semester_name,
        courses: [],
        semesterCredits: 0,
        semesterGpUnits: 0,
        semesterCgpaCredits: 0,
        gpa: 0.0
      };
    }

    const hasGrade = e.grade !== null;
    const isPassed = hasGrade && e.grade !== 'F' && e.status === 'completed';
    const gradePoint = hasGrade ? getGradePoint(e.grade) : 0;
    const creditUnits = e.credit_units;

    if (hasGrade) {
      semesterMap[semKey].semesterCgpaCredits += creditUnits;
      semesterMap[semKey].semesterGpUnits += (creditUnits * gradePoint);
      
      totalCgpaCredits += creditUnits;
      totalGpUnits += (creditUnits * gradePoint);
      
      if (isPassed) {
        totalEarnedCredits += creditUnits;
      }
    }

    semesterMap[semKey].semesterCredits += creditUnits;
    semesterMap[semKey].courses.push({
      id: e.id,
      code: e.code,
      title: e.title,
      credit_units: creditUnits,
      grade: e.grade,
      status: e.status,
      grade_point: gradePoint
    });
  }

  // Calculate GPA per semester
  for (const semKey in semesterMap) {
    const sem = semesterMap[semKey];
    if (sem.semesterCgpaCredits > 0) {
      sem.gpa = parseFloat((sem.semesterGpUnits / sem.semesterCgpaCredits).toFixed(2));
    } else {
      sem.gpa = 0.0;
    }
  }

  const cgpa = totalCgpaCredits > 0 ? parseFloat((totalGpUnits / totalCgpaCredits).toFixed(2)) : 0.00;

  // Determine Academic Standing
  let standing = 'good';
  if (cgpa < 1.50 && totalCgpaCredits > 0) {
    standing = 'probation';
  }
  if (cgpa < 1.00 && totalCgpaCredits > 12) { // Allow some slack for freshers
    standing = 'suspension';
  }

  // Update student table with current CGPA & credits
  await db.execute(
    `UPDATE students SET cgpa = ?, total_credits_earned = ?, academic_standing = ? WHERE id = ?`,
    [cgpa, totalEarnedCredits, standing, studentId]
  );

  return {
    cgpa,
    totalEarnedCredits,
    standing,
    semesters: Object.values(semesterMap),
    rawEnrollments: enrollments
  };
}

/**
 * Validates course prerequisites for a list of proposed courses.
 * Checks whether the student has passed the prerequisites.
 * Returns: { isValid: boolean, unmetPrerequisites: [ { courseId, courseCode, courseTitle, missingPrereqs: [] } ] }
 */
async function validatePrerequisites(studentId, courseIds) {
  if (!courseIds || courseIds.length === 0) {
    return { isValid: true, unmetPrerequisites: [] };
  }

  // Get student's completed and passed courses
  const [completedRows] = await db.execute(
    `SELECT course_id FROM enrollments 
     WHERE student_id = ? AND grade IS NOT NULL AND grade != 'F' AND status = 'completed'`,
    [studentId]
  );
  const completedCourseIds = new Set(completedRows.map(row => row.course_id));

  // Get prerequisites for the requested courses
  const [prereqRows] = await db.execute(
    `SELECT cp.course_id, cp.prerequisite_course_id, 
            c.code AS course_code, c.title AS course_title,
            p.code AS prereq_code, p.title AS prereq_title
     FROM course_prerequisites cp
     JOIN courses c ON cp.course_id = c.id
     JOIN courses p ON cp.prerequisite_course_id = p.id
     WHERE cp.course_id IN (${courseIds.map(() => '?').join(',')})`,
    courseIds
  );

  // Group prerequisites by course_id
  const prereqMap = {};
  for (const row of prereqRows) {
    if (!prereqMap[row.course_id]) {
      prereqMap[row.course_id] = {
        code: row.course_code,
        title: row.course_title,
        missing: []
      };
    }
    if (!completedCourseIds.has(row.prerequisite_course_id)) {
      prereqMap[row.course_id].missing.push({
        id: row.prerequisite_course_id,
        code: row.prereq_code,
        title: row.prereq_title
      });
    }
  }

  const unmetPrerequisites = [];
  for (const courseId of courseIds) {
    if (prereqMap[courseId] && prereqMap[courseId].missing.length > 0) {
      unmetPrerequisites.push({
        courseId: parseInt(courseId),
        courseCode: prereqMap[courseId].code,
        courseTitle: prereqMap[courseId].title,
        missingPrereqs: prereqMap[courseId].missing
      });
    }
  }

  return {
    isValid: unmetPrerequisites.length === 0,
    unmetPrerequisites
  };
}

/**
 * Validates the proposed semester credit load against limits.
 * Limits are fetched from policy table.
 */
async function validateCreditLoad(proposedCredits) {
  // Fetch limits from policies
  const [policyRows] = await db.execute(
    `SELECT policy_key, policy_value FROM academic_policies 
     WHERE policy_key IN ('SEMESTER_MIN_CREDITS', 'SEMESTER_MAX_CREDITS')`
  );

  let minCredits = 9;
  let maxCredits = 24;

  for (const row of policyRows) {
    if (row.policy_key === 'SEMESTER_MIN_CREDITS') {
      minCredits = parseInt(row.policy_value);
    }
    if (row.policy_key === 'SEMESTER_MAX_CREDITS') {
      maxCredits = parseInt(row.policy_value);
    }
  }

  if (proposedCredits < minCredits) {
    return {
      isValid: false,
      reason: `Proposed credit load (${proposedCredits}) is less than the minimum required (${minCredits} credit units).`
    };
  }

  if (proposedCredits > maxCredits) {
    return {
      isValid: false,
      reason: `Proposed credit load (${proposedCredits}) exceeds the maximum allowed (${maxCredits} credit units).`
    };
  }

  return { isValid: true };
}

/**
 * Performs a comprehensive graduation audit for a student.
 * Evaluates:
 * (a) Total credit units earned >= program requirement (from policy/env)
 * (b) All compulsory core courses completed (passed with non-F grade)
 * (c) CGPA >= minimum threshold (from policy/env)
 */
async function evaluateGraduationAudit(studentId) {
  // Fetch academic progress first (this recalculates CGPA & total credits, and updates DB)
  const progress = await computeAcademicProgress(studentId);

  // Fetch policies
  const [policyRows] = await db.execute(
    `SELECT policy_key, policy_value FROM academic_policies 
     WHERE policy_key IN ('PROGRAM_TOTAL_CREDITS', 'CGPA_GRADUATION_THRESHOLD', 'CORE_COURSES_REQUIRED')`
  );

  let requiredCredits = 120;
  let requiredCgpa = 1.00;
  let coreCourseCodes = [];

  for (const row of policyRows) {
    if (row.policy_key === 'PROGRAM_TOTAL_CREDITS') {
      requiredCredits = parseInt(row.policy_value);
    }
    if (row.policy_key === 'CGPA_GRADUATION_THRESHOLD') {
      requiredCgpa = parseFloat(row.policy_value);
    }
    if (row.policy_key === 'CORE_COURSES_REQUIRED') {
      coreCourseCodes = row.policy_value.split(',').map(c => c.trim()).filter(Boolean);
    }
  }

  // Fallback to courses database if CORE_COURSES_REQUIRED policy isn't set
  if (coreCourseCodes.length === 0) {
    const [coreCoursesDb] = await db.execute(`SELECT code FROM courses WHERE is_core = TRUE`);
    coreCourseCodes = coreCoursesDb.map(row => row.code);
  }

  // Find missing core courses
  const [passedRows] = await db.execute(
    `SELECT c.code FROM enrollments e
     JOIN courses c ON e.course_id = c.id
     WHERE e.student_id = ? AND e.grade IS NOT NULL AND e.grade != 'F' AND e.status = 'completed'`,
    [studentId]
  );
  const passedCourseCodes = new Set(passedRows.map(row => row.code));

  const missingCoreCourses = coreCourseCodes.filter(code => !passedCourseCodes.has(code));
  const coreCoursesCompleted = missingCoreCourses.length === 0;

  const creditCheck = progress.totalEarnedCredits >= requiredCredits;
  const cgpaCheck = progress.cgpa >= requiredCgpa;

  const isEligible = creditCheck && cgpaCheck && coreCoursesCompleted;

  const deficiencyDetails = {
    credits_shortfall: Math.max(0, requiredCredits - progress.totalEarnedCredits),
    cgpa_status: cgpaCheck ? 'meets_minimum' : 'below_minimum',
    missing_core_courses: missingCoreCourses,
    reason: isEligible ? 'Passed all requirements' : 'Failed one or more graduation requirements'
  };

  return {
    isEligible,
    cgpa: progress.cgpa,
    requiredCgpa,
    totalCredits: progress.totalEarnedCredits,
    requiredCredits,
    coreCoursesCompleted,
    missingCoreCourses,
    deficiencyDetails
  };
}

module.exports = {
  computeAcademicProgress,
  validatePrerequisites,
  validateCreditLoad,
  evaluateGraduationAudit,
  getGradePoint
};
