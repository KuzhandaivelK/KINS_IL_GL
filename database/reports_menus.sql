-- ============================================================================
-- KINS ENTERPRISE LIFE INSURANCE CORE SYSTEM
-- REGISTER 7 REPORT SUBMENUS UNDER REPORTS (MTBL_MENU)
-- ============================================================================

MERGE INTO MTBL_MENU tgt
USING (
  SELECT 'RPT_PROPOSAL_REG'   AS MENU_ID, 'Proposal Register'          AS MENU_NAME, 'REPORTS' AS MENU_PARENT_ID, '/reports/proposal-register'    AS MENU_PATH, 1 AS MENU_SEQ_NO FROM DUAL UNION ALL
  SELECT 'RPT_POLICY_REG',               'Policy Register',                          'REPORTS',                   '/reports/policy-register',                  2 FROM DUAL UNION ALL
  SELECT 'RPT_CLAIMS_REG',               'Claims Register',                          'REPORTS',                   '/reports/claims-register',                  3 FROM DUAL UNION ALL
  SELECT 'RPT_REGULATORY',               'Regulatory Returns',                       'REPORTS',                   '/reports/regulatory-returns',               4 FROM DUAL UNION ALL
  SELECT 'RPT_ACTUARIAL',                'Actuarial Valuation Reports',              'REPORTS',                   '/reports/actuarial-valuation',              5 FROM DUAL UNION ALL
  SELECT 'RPT_LAPSE_ANALYSIS',           'Lapse Analysis',                           'REPORTS',                   '/reports/lapse-analysis',                   6 FROM DUAL UNION ALL
  SELECT 'RPT_MGMT_DASHBOARD',           'Management Dashboards',                    'REPORTS',                   '/reports/management-dashboard',             7 FROM DUAL UNION ALL
  SELECT 'RPT_COMM_STMT',                'Commission Statement',                     'REPORTS',                   '/reports/commission-statement',             8 FROM DUAL UNION ALL
  SELECT 'RPT_PREM_STMT',                'Premium Statement',                        'REPORTS',                   '/reports/premium-statement',                9 FROM DUAL
) src
ON (tgt.MENU_ID = src.MENU_ID)
WHEN MATCHED THEN
  UPDATE SET
    tgt.MENU_NAME = src.MENU_NAME,
    tgt.MENU_PARENT_ID = src.MENU_PARENT_ID,
    tgt.MENU_PATH = src.MENU_PATH,
    tgt.MENU_SEQ_NO = src.MENU_SEQ_NO
WHEN NOT MATCHED THEN
  INSERT (MENU_ID, MENU_NAME, MENU_PARENT_ID, MENU_PATH, MENU_SEQ_NO)
  VALUES (src.MENU_ID, src.MENU_NAME, src.MENU_PARENT_ID, src.MENU_PATH, src.MENU_SEQ_NO);
/
COMMIT;
