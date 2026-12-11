from app.prediction import EXPECTED_FEATURES, predictor


def test_model_bundle_loads_and_predicts():
    assert predictor.ready
    assert predictor.features == EXPECTED_FEATURES
    result = predictor.predict({'V00AGE': 65, 'P02SEX': 2, 'xrkl_baseline': 2, 'joint_space_narrowing': 1, 'womac_stiffness': 2, 'womac_disability': 10})
    assert 0 <= result['probability'] <= 1
    assert result['prediction_horizon_months'] == 48
    assert result['prediction'] == int(result['probability'] >= result['threshold'])


def test_threshold_is_saved_bundle_threshold():
    assert predictor.threshold == 0.5

def test_candidate_a_feature_order_excludes_obsolete_inputs():
    assert EXPECTED_FEATURES == ['V00AGE', 'P02SEX', 'xrkl_baseline', 'joint_space_narrowing', 'womac_stiffness', 'womac_disability']
    assert not {'P01BMI', 'P01HEIGHT', 'P01WEIGHT'} & set(EXPECTED_FEATURES)

def test_threshold_is_applied_at_point_five():
    result = predictor.predict({'V00AGE': 65, 'P02SEX': 2, 'xrkl_baseline': 2, 'joint_space_narrowing': 1, 'womac_stiffness': 2, 'womac_disability': 10})
    assert result['prediction'] == int(result['probability'] >= 0.5)
