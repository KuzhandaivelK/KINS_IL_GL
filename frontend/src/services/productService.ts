import {
  ProductItem,
  ProductDetail,
  ProductFormData,
  ProductApiResponse,
  VulFundMasterItem
} from '../types/product';

const API_BASE_URL = '/api/products';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const productService = {
  /**
   * Fetch available investment funds for VUL product configuration
   */
  async getAvailableVulFunds(): Promise<{ success: boolean; funds: VulFundMasterItem[] }> {
    const res = await fetch(`${API_BASE_URL}/vul/funds`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    return { success: !!data.success, funds: data.funds || [] };
  },

  /**
   * Fetch all products with optional filters
   */
  async getProducts(search?: string, prodType?: string, lob?: string): Promise<ProductApiResponse<ProductItem>> {
    const params = new URLSearchParams();
    if (search && search.trim() !== '') params.append('search', search.trim());
    if (prodType && prodType.trim() !== '') params.append('prodType', prodType.trim());
    if (lob && lob.trim() !== '' && lob !== 'ALL') params.append('lob', lob.trim());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}${queryString}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Server returned unexpected response (status ${res.status})`);
    }

    const data: ProductApiResponse<ProductItem> = await res.json();
    return data;
  },

  /**
   * Fetch a single product by code with its attached covers
   */
  async getProductByCode(prodCode: string): Promise<ProductApiResponse<ProductDetail>> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(prodCode)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(`Server returned unexpected response (status ${res.status})`);
    }

    const data: ProductApiResponse<ProductDetail> = await res.json();
    return data;
  },

  /**
   * Create a new product with attached covers
   */
  async createProduct(formData: ProductFormData): Promise<ProductApiResponse<ProductDetail>> {
    const payload = {
      PROD_CODE: formData.PROD_CODE.trim().toUpperCase(),
      PROD_NAME: formData.PROD_NAME.trim(),
      PROD_TYPE: formData.PROD_TYPE || 'T',
      PROD_TERM_FM: formData.PROD_TERM_FM === '' ? null : Number(formData.PROD_TERM_FM),
      PROD_TERM_TO: formData.PROD_TERM_TO === '' ? null : Number(formData.PROD_TERM_TO),
      PROD_MIN_AGE: formData.PROD_MIN_AGE === '' ? null : Number(formData.PROD_MIN_AGE),
      PROD_MAX_AGE: formData.PROD_MAX_AGE === '' ? null : Number(formData.PROD_MAX_AGE),
      PROD_AGE_CALC_MTHD: formData.PROD_AGE_CALC_MTHD || 'ANB',
      PROD_JOINT_LIFE_YN: formData.PROD_JOINT_LIFE_YN || 'N',
      PROD_PERIOD_MULTIPLE: formData.PROD_PERIOD_MULTIPLE === '' ? 1 : Number(formData.PROD_PERIOD_MULTIPLE),
      PROD_VALID_FM_DT: formData.PROD_VALID_FM_DT || null,
      PROD_VALID_TO_DT: formData.PROD_VALID_TO_DT || null,
      PROD_COOLOFF_DAYS: formData.PROD_COOLOFF_DAYS === '' ? 15 : Number(formData.PROD_COOLOFF_DAYS),
      PROD_MIN_SA: formData.PROD_MIN_SA === '' ? null : Number(formData.PROD_MIN_SA),
      PROD_MAX_SA: formData.PROD_MAX_SA === '' ? null : Number(formData.PROD_MAX_SA),
      PROD_COMM_CODE: formData.PROD_COMM_CODE.trim() || null,
      PROD_SURR_YN: formData.PROD_SURR_YN || 'N',
      PROD_SURR_YEARS: formData.PROD_SURR_YEARS === '' ? null : Number(formData.PROD_SURR_YEARS),
      PROD_LOAN_YN: formData.PROD_LOAN_YN || 'N',
      PROD_MAT_YN: formData.PROD_MAT_YN || 'N',
      PROD_WITHDRAW_YN: formData.PROD_WITHDRAW_YN || 'N',
      PROD_BONUS_CALC_MTHD: formData.PROD_BONUS_CALC_MTHD || 'MONTHLY',
      PROD_FUND_LINKED_YN: formData.PROD_FUND_LINKED_YN || (formData.PROD_TYPE === 'VUL' ? 'Y' : 'N'),
      PROD_ESCALATION_YN: formData.PROD_ESCALATION_YN || (formData.PROD_TYPE === 'VUL' ? 'Y' : 'N'),
      PROD_ESCALATION_RATE: formData.PROD_ESCALATION_RATE === '' || formData.PROD_ESCALATION_RATE === undefined ? 0 : Number(formData.PROD_ESCALATION_RATE),
      PROD_ESCALATION_TYPE: formData.PROD_ESCALATION_TYPE || 'COMPOUND',
      PROD_ESCALATION_MAX_YRS: formData.PROD_ESCALATION_MAX_YRS === '' || formData.PROD_ESCALATION_MAX_YRS === undefined ? null : Number(formData.PROD_ESCALATION_MAX_YRS),
      PROD_ALLOC_CHARGE_PCT: formData.PROD_ALLOC_CHARGE_PCT === '' || formData.PROD_ALLOC_CHARGE_PCT === undefined ? 5 : Number(formData.PROD_ALLOC_CHARGE_PCT),
      PROD_ADMIN_FEE_MONTHLY: formData.PROD_ADMIN_FEE_MONTHLY === '' || formData.PROD_ADMIN_FEE_MONTHLY === undefined ? 100 : Number(formData.PROD_ADMIN_FEE_MONTHLY),
      PROD_FMC_PCT: formData.PROD_FMC_PCT === '' || formData.PROD_FMC_PCT === undefined ? 1.35 : Number(formData.PROD_FMC_PCT),
      PROD_MORTALITY_FACTOR: formData.PROD_MORTALITY_FACTOR === '' || formData.PROD_MORTALITY_FACTOR === undefined ? 1 : Number(formData.PROD_MORTALITY_FACTOR),
      PROD_DEATH_BENEFIT_OPT: formData.PROD_DEATH_BENEFIT_OPT || 'OPTION_B',
      PROD_PROJ_LOW_RATE: formData.PROD_PROJ_LOW_RATE === '' || formData.PROD_PROJ_LOW_RATE === undefined ? 4 : Number(formData.PROD_PROJ_LOW_RATE),
      PROD_PROJ_HIGH_RATE: formData.PROD_PROJ_HIGH_RATE === '' || formData.PROD_PROJ_HIGH_RATE === undefined ? 8 : Number(formData.PROD_PROJ_HIGH_RATE),
      covers: formData.covers.map((c) => ({
        MPC_COVER_CODE: c.MPC_COVER_CODE,
        MPC_DEFAULT_YN: c.MPC_DEFAULT_YN,
        MPC_MANDATORY_YN: c.MPC_MANDATORY_YN,
        MPC_MAX_AGE_ON_MAT: c.MPC_MAX_AGE_ON_MAT === null || c.MPC_MAX_AGE_ON_MAT === undefined ? null : Number(c.MPC_MAX_AGE_ON_MAT),
        MPC_PERIOD: c.MPC_PERIOD === null || c.MPC_PERIOD === undefined ? null : Number(c.MPC_PERIOD),
        MPC_PREM_PAY_YRS: c.MPC_PREM_PAY_YRS === null || c.MPC_PREM_PAY_YRS === undefined ? null : Number(c.MPC_PREM_PAY_YRS)
      })),
      vulFunds: (formData.vulFunds || []).map((f) => ({
        FUND_CODE: f.FUND_CODE,
        DEFAULT_ALLOC_PCT: Number(f.DEFAULT_ALLOC_PCT || 0),
        MIN_ALLOC_PCT: f.MIN_ALLOC_PCT === null || f.MIN_ALLOC_PCT === undefined ? 0 : Number(f.MIN_ALLOC_PCT),
        MAX_ALLOC_PCT: f.MAX_ALLOC_PCT === null || f.MAX_ALLOC_PCT === undefined ? 100 : Number(f.MAX_ALLOC_PCT),
        FMC_OVERRIDE_PCT: f.FMC_OVERRIDE_PCT === null || f.FMC_OVERRIDE_PCT === undefined ? null : Number(f.FMC_OVERRIDE_PCT)
      })),
      vulChargeTiers: (formData.vulChargeTiers || []).map((t) => ({
        POLICY_YEAR_FROM: Number(t.POLICY_YEAR_FROM || 1),
        POLICY_YEAR_TO: Number(t.POLICY_YEAR_TO || 1),
        ALLOC_CHARGE_PCT: Number(t.ALLOC_CHARGE_PCT || 0),
        SURRENDER_CHARGE_PCT: Number(t.SURRENDER_CHARGE_PCT || 0)
      }))
    };

    const res = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    const data: ProductApiResponse<ProductDetail> = await res.json();
    return data;
  },

  /**
   * Update an existing product and its attached covers
   */
  async updateProduct(prodCode: string, formData: ProductFormData): Promise<ProductApiResponse<ProductDetail>> {
    const payload = {
      PROD_NAME: formData.PROD_NAME.trim(),
      PROD_TYPE: formData.PROD_TYPE || 'T',
      PROD_TERM_FM: formData.PROD_TERM_FM === '' ? null : Number(formData.PROD_TERM_FM),
      PROD_TERM_TO: formData.PROD_TERM_TO === '' ? null : Number(formData.PROD_TERM_TO),
      PROD_MIN_AGE: formData.PROD_MIN_AGE === '' ? null : Number(formData.PROD_MIN_AGE),
      PROD_MAX_AGE: formData.PROD_MAX_AGE === '' ? null : Number(formData.PROD_MAX_AGE),
      PROD_AGE_CALC_MTHD: formData.PROD_AGE_CALC_MTHD || 'ANB',
      PROD_JOINT_LIFE_YN: formData.PROD_JOINT_LIFE_YN || 'N',
      PROD_PERIOD_MULTIPLE: formData.PROD_PERIOD_MULTIPLE === '' ? 1 : Number(formData.PROD_PERIOD_MULTIPLE),
      PROD_VALID_FM_DT: formData.PROD_VALID_FM_DT || null,
      PROD_VALID_TO_DT: formData.PROD_VALID_TO_DT || null,
      PROD_COOLOFF_DAYS: formData.PROD_COOLOFF_DAYS === '' ? 15 : Number(formData.PROD_COOLOFF_DAYS),
      PROD_MIN_SA: formData.PROD_MIN_SA === '' ? null : Number(formData.PROD_MIN_SA),
      PROD_MAX_SA: formData.PROD_MAX_SA === '' ? null : Number(formData.PROD_MAX_SA),
      PROD_COMM_CODE: formData.PROD_COMM_CODE.trim() || null,
      PROD_SURR_YN: formData.PROD_SURR_YN || 'N',
      PROD_SURR_YEARS: formData.PROD_SURR_YEARS === '' ? null : Number(formData.PROD_SURR_YEARS),
      PROD_LOAN_YN: formData.PROD_LOAN_YN || 'N',
      PROD_MAT_YN: formData.PROD_MAT_YN || 'N',
      PROD_WITHDRAW_YN: formData.PROD_WITHDRAW_YN || 'N',
      PROD_BONUS_CALC_MTHD: formData.PROD_BONUS_CALC_MTHD || 'MONTHLY',
      PROD_FUND_LINKED_YN: formData.PROD_FUND_LINKED_YN || (formData.PROD_TYPE === 'VUL' ? 'Y' : 'N'),
      PROD_ESCALATION_YN: formData.PROD_ESCALATION_YN || (formData.PROD_TYPE === 'VUL' ? 'Y' : 'N'),
      PROD_ESCALATION_RATE: formData.PROD_ESCALATION_RATE === '' || formData.PROD_ESCALATION_RATE === undefined ? 0 : Number(formData.PROD_ESCALATION_RATE),
      PROD_ESCALATION_TYPE: formData.PROD_ESCALATION_TYPE || 'COMPOUND',
      PROD_ESCALATION_MAX_YRS: formData.PROD_ESCALATION_MAX_YRS === '' || formData.PROD_ESCALATION_MAX_YRS === undefined ? null : Number(formData.PROD_ESCALATION_MAX_YRS),
      PROD_ALLOC_CHARGE_PCT: formData.PROD_ALLOC_CHARGE_PCT === '' || formData.PROD_ALLOC_CHARGE_PCT === undefined ? 5 : Number(formData.PROD_ALLOC_CHARGE_PCT),
      PROD_ADMIN_FEE_MONTHLY: formData.PROD_ADMIN_FEE_MONTHLY === '' || formData.PROD_ADMIN_FEE_MONTHLY === undefined ? 100 : Number(formData.PROD_ADMIN_FEE_MONTHLY),
      PROD_FMC_PCT: formData.PROD_FMC_PCT === '' || formData.PROD_FMC_PCT === undefined ? 1.35 : Number(formData.PROD_FMC_PCT),
      PROD_MORTALITY_FACTOR: formData.PROD_MORTALITY_FACTOR === '' || formData.PROD_MORTALITY_FACTOR === undefined ? 1 : Number(formData.PROD_MORTALITY_FACTOR),
      PROD_DEATH_BENEFIT_OPT: formData.PROD_DEATH_BENEFIT_OPT || 'OPTION_B',
      PROD_PROJ_LOW_RATE: formData.PROD_PROJ_LOW_RATE === '' || formData.PROD_PROJ_LOW_RATE === undefined ? 4 : Number(formData.PROD_PROJ_LOW_RATE),
      PROD_PROJ_HIGH_RATE: formData.PROD_PROJ_HIGH_RATE === '' || formData.PROD_PROJ_HIGH_RATE === undefined ? 8 : Number(formData.PROD_PROJ_HIGH_RATE),
      covers: formData.covers.map((c) => ({
        MPC_COVER_CODE: c.MPC_COVER_CODE,
        MPC_DEFAULT_YN: c.MPC_DEFAULT_YN,
        MPC_MANDATORY_YN: c.MPC_MANDATORY_YN,
        MPC_MAX_AGE_ON_MAT: c.MPC_MAX_AGE_ON_MAT === null || c.MPC_MAX_AGE_ON_MAT === undefined ? null : Number(c.MPC_MAX_AGE_ON_MAT),
        MPC_PERIOD: c.MPC_PERIOD === null || c.MPC_PERIOD === undefined ? null : Number(c.MPC_PERIOD),
        MPC_PREM_PAY_YRS: c.MPC_PREM_PAY_YRS === null || c.MPC_PREM_PAY_YRS === undefined ? null : Number(c.MPC_PREM_PAY_YRS)
      })),
      vulFunds: (formData.vulFunds || []).map((f) => ({
        FUND_CODE: f.FUND_CODE,
        DEFAULT_ALLOC_PCT: Number(f.DEFAULT_ALLOC_PCT || 0),
        MIN_ALLOC_PCT: f.MIN_ALLOC_PCT === null || f.MIN_ALLOC_PCT === undefined ? 0 : Number(f.MIN_ALLOC_PCT),
        MAX_ALLOC_PCT: f.MAX_ALLOC_PCT === null || f.MAX_ALLOC_PCT === undefined ? 100 : Number(f.MAX_ALLOC_PCT),
        FMC_OVERRIDE_PCT: f.FMC_OVERRIDE_PCT === null || f.FMC_OVERRIDE_PCT === undefined ? null : Number(f.FMC_OVERRIDE_PCT)
      })),
      vulChargeTiers: (formData.vulChargeTiers || []).map((t) => ({
        POLICY_YEAR_FROM: Number(t.POLICY_YEAR_FROM || 1),
        POLICY_YEAR_TO: Number(t.POLICY_YEAR_TO || 1),
        ALLOC_CHARGE_PCT: Number(t.ALLOC_CHARGE_PCT || 0),
        SURRENDER_CHARGE_PCT: Number(t.SURRENDER_CHARGE_PCT || 0)
      }))
    };

    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(prodCode)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    const data: ProductApiResponse<ProductDetail> = await res.json();
    return data;
  },

  /**
   * Delete a product and its covers
   */
  async deleteProduct(prodCode: string): Promise<ProductApiResponse<never>> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(prodCode)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const data: ProductApiResponse<never> = await res.json();
    return data;
  }
};
