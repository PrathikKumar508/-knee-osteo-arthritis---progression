// Verified from experiments/rf_48m_comparison/candidate_a_model_artifact/
// metadata.json, verification_metrics.csv, verification_report.md,
// test_predictions.csv, and combined_womac_age_experiment/results.csv.
export const candidateA = {
  summary: {
    trainingRecords: 5684,
    testRecords: 1436,
    trainingParticipants: 2917,
    testParticipants: 731,
    rocAuc: 0.6433282026995026,
    prAuc: 0.21827531892006213,
    featureCount: 6,
    algorithm: 'Random Forest Classifier',
    horizon: '48 months',
    threshold: 0.5,
  },
  test: {
    accuracy: 0.6476323119777159,
    precision: 0.22014925373134328,
    recall: 0.5728155339805825,
    specificity: 0.6601626016260163,
    f1: 0.31805929919137466,
    confusion: { tn: 812, fp: 418, fn: 88, tp: 118 },
    outcomes: [
      { label: 'No progression', count: 1230 },
      { label: 'Progression', count: 206 },
    ],
  },
  crossValidation: { rocAuc: 0.6319901807020482, rocAucSd: 0.03164233725732643, prAuc: 0.21104928655666538, prAucSd: 0.03289628995210161 },
  features: [
    { name: 'V00AGE', label: 'Age', importance: 0.31091057586559884 },
    { name: 'P02SEX', label: 'Sex', importance: 0.04241413518277001 },
    { name: 'xrkl_baseline', label: 'Baseline KL grade', importance: 0.22068684481271172 },
    { name: 'joint_space_narrowing', label: 'Joint-space narrowing', importance: 0.05560327477148085 },
    { name: 'womac_stiffness', label: 'WOMAC stiffness', importance: 0.10857653769400147 },
    { name: 'womac_disability', label: 'WOMAC disability', importance: 0.2618086316734372 },
  ],
  configuration: [
    ['Trees', '300'], ['Maximum depth', '10'], ['Minimum samples per leaf', '5'],
    ['Class weighting', 'Balanced'], ['Random state', '42'], ['Threshold', '0.50'],
  ],
};
