import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  getConfirmationRecordDetail,
  acceptConfirmationRecord,
  sendSignContractOtp
} from '../services/confirmationRecordService';
import timelineSettingService from '../services/timelineSettingService';
import { translateVehicleTypeToVi } from '../utils/translations';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from './modals/ConfirmModal';
import ContractOtpModal from './modals/ContractOtpModal';
import {
  X,
  FileText,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CheckSquare,
  Square,
  Printer,
  Check
} from 'lucide-react';

const ContractDetailModal = ({ contractId, isOpen, onClose, onRefresh }) => {
  const { t, i18n } = useTranslation('customer');
  const isEn = i18n.language?.startsWith('en');
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const isCustomer = user?.role?.name === 'CUSTOMER' || user?.role === 'CUSTOMER';

  const [contract, setContract] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const [customerAddress, setCustomerAddress] = useState('');
  const [customerIdCard, setCustomerIdCard] = useState('');

  const [isTermsAgreed, setIsTermsAgreed] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [signOtpModalOpen, setSignOtpModalOpen] = useState(false);
  const [signOtpEmailHint, setSignOtpEmailHint] = useState('');
  const [signOtpError, setSignOtpError] = useState('');
  const [sendingSignOtp, setSendingSignOtp] = useState(false);
  const [timelineSettings, setTimelineSettings] = useState(null);

  useEffect(() => {
    timelineSettingService.getSettings()
      .then((res) => {
        if (res?.data?.calculated) {
          setTimelineSettings(res.data.calculated);
        }
      })
      .catch(() => {});
  }, []);

  const fetchDetail = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getConfirmationRecordDetail(contractId);
      const data = res.data?.confirmation_record || res.confirmation_record;
      setContract(data);
      const custInfo = data?.contract_snapshot?.customer_info || {};
      const rawVeh = data?.reservation?.vehicle_info || data?.contract_snapshot?.vehicle_info?.vehicle_info_raw || '';
      const cccdM = rawVeh.match(/(?:CCCD|CMND|Số CMND|Số CCCD)[:\s]+([^|\]\-,\n]+)/i);
      const dcM = rawVeh.match(/(?:ĐC|Địa chỉ|DC)[:\s]+([^|\]\n]+)/i);

      const parsedCccd =
        custInfo.customer_id_card && custInfo.customer_id_card !== 'Chưa cập nhật' && custInfo.customer_id_card.trim() !== ''
          ? custInfo.customer_id_card
          : cccdM ? cccdM[1].trim() : localStorage.getItem('customer_id_card') || '';

      const parsedAddress =
        custInfo.customer_address && custInfo.customer_address !== 'Chưa cập nhật' && custInfo.customer_address.trim() !== ''
          ? custInfo.customer_address
          : dcM ? dcM[1].trim() : localStorage.getItem('customer_address') || data?.reservation?.customer?.address || '';

      setCustomerAddress(parsedAddress);
      setCustomerIdCard(parsedCccd);
      if (data?.status === 'ACTIVE' || data?.customer_agreed_at) {
        setIsTermsAgreed(true);
      } else {
        setIsTermsAgreed(false);
      }
    } catch (err) {
      setError(err.message || tRef.current('contractModal.loadError'));
    } finally {
      setLoading(false);
    }
  }, [contractId]);

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('contract-modal-open');
    } else {
      document.body.classList.remove('contract-modal-open');
    }
    return () => {
      document.body.classList.remove('contract-modal-open');
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && contractId) {
      fetchDetail();
    } else {
      setContract(null);
      setError(null);
      setSuccessMsg(null);
      setCustomerAddress('');
      setCustomerIdCard('');
      setIsTermsAgreed(false);
      setConfirmModalOpen(false);
    }
  }, [isOpen, contractId, fetchDetail]);

  const snapshot = contract?.contract_snapshot || {};
  const contractInfo = snapshot.contract_info || {};
  const ownerInfo = snapshot.owner_info || {};
  const customerInfo = snapshot.customer_info || {};

  const noticeText = timelineSettings?.terminationNoticeText || '15 ngày';
  const formatNoticeInTerms = (content) => {
    if (!content) return '';
    return content.replace(/ít nhất (?:15 ngày|\d+\s*(?:ngày|phút|giờ))/g, `ít nhất ${noticeText}`);
  };
  const vehicleInfo = snapshot.vehicle_info || {};
  const rentalInfo = snapshot.rental_info || {};
  const terms = snapshot.terms_and_conditions || {};

  const isPendingSignature = contract?.status === 'PENDING_SIGNATURE';
  const isActive = contract?.status === 'ACTIVE';

  const rawVehicle = contract?.reservation?.vehicle_info || snapshot?.vehicle_info?.vehicle_info_raw || '';
  const cccdMatch = rawVehicle.match(/(?:CCCD|CMND|Số CMND|Số CCCD)[:\s]+([^|\]\-,\n]+)/i);
  const dcMatch = rawVehicle.match(/(?:ĐC|Địa chỉ|DC)[:\s]+([^|\]\n]+)/i);
  const fallbackCccd = cccdMatch ? cccdMatch[1].trim() : '';
  const fallbackAddress = dcMatch ? dcMatch[1].trim() : '';

  const displayIdCard =
    customerInfo.customer_id_card &&
    customerInfo.customer_id_card !== 'Chưa cập nhật' &&
    customerInfo.customer_id_card.trim() !== ''
      ? customerInfo.customer_id_card
      : fallbackCccd || customerIdCard || localStorage.getItem('customer_id_card') || 'Chưa cập nhật';

  const displayAddress =
    customerInfo.customer_address &&
    customerInfo.customer_address !== 'Chưa cập nhật' &&
    customerInfo.customer_address.trim() !== ''
      ? customerInfo.customer_address
      : fallbackAddress || customerAddress || localStorage.getItem('customer_address') || contract?.reservation?.customer?.address || 'Chưa cập nhật';

  const contractIssueDate = contract?.created_at ? new Date(contract.created_at) : new Date();

  const handleRequestSignOtp = async () => {
    try {
      setSendingSignOtp(true);
      setError(null);
      setSignOtpError('');
      const res = await sendSignContractOtp(contractId);
      setSignOtpEmailHint(res?.data?.email || contract?.reservation?.customer?.email || '');
      setConfirmModalOpen(false);
      setSignOtpModalOpen(true);
    } catch (err) {
      setError(
        err.message ||
          (isEn ? 'Could not send contract signing OTP!' : 'Không thể gửi mã OTP xác nhận ký hợp đồng!')
      );
    } finally {
      setSendingSignOtp(false);
    }
  };

  const handleResendSignOtp = async () => {
    try {
      setSendingSignOtp(true);
      setSignOtpError('');
      const res = await sendSignContractOtp(contractId);
      setSignOtpEmailHint(res?.data?.email || signOtpEmailHint);
    } catch (err) {
      setSignOtpError(err.message || (isEn ? 'Could not resend OTP!' : 'Không thể gửi lại mã OTP!'));
    } finally {
      setSendingSignOtp(false);
    }
  };

  const handleExecuteAccept = async (otpCode) => {
    try {
      setAccepting(true);
      setError(null);
      setSignOtpError('');
      const payload = {
        customer_address: (displayAddress && displayAddress !== 'Chưa cập nhật') ? displayAddress : (customerAddress?.trim() || ''),
        customer_id_card: (displayIdCard && displayIdCard !== 'Chưa cập nhật') ? displayIdCard : (customerIdCard?.trim() || ''),
        otp_code: otpCode
      };
      const res = await acceptConfirmationRecord(contractId, payload);
      const updated = res.data?.confirmation_record || res.confirmation_record;
      setSuccessMsg(t('contractModal.acceptSuccess'));
      setContract(updated);
      setSignOtpModalOpen(false);
      if (onRefresh) onRefresh();
    } catch (err) {
      const msg = err.message || t('contractModal.acceptError');
      setSignOtpError(msg);
      setError(msg);
    } finally {
      setAccepting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="contract-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fadeIn print:static print:bg-white print:p-0 print:m-0 print:block">
      <div
        className="contract-modal-dialog bg-white rounded-3xl shadow-2xl border border-slate-200/80 w-full max-w-4xl lg:max-w-5xl overflow-hidden transform transition-all duration-200 h-[92vh] max-h-[92vh] flex flex-col print:h-auto print:max-h-none print:overflow-visible print:border-none print:shadow-none print:rounded-none print:max-w-none print:block"
        onClick={(e) => e.stopPropagation()}
      >
        
        <div className="print:hidden px-6 sm:px-8 py-5 bg-gradient-to-r from-neighbor-900 via-neighbor-800 to-neighbor-900 text-white flex items-center justify-between shrink-0 border-b border-neighbor-800">
          <div className="flex items-center gap-3.5 min-w-0 pr-4">
            <div className="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center shrink-0 border border-white/15 shadow-xs">
              <FileText className="w-6 h-6 text-neighbor-200" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-neighbor-200 font-semibold uppercase block tracking-wider">
                {t('contractModal.brand')}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight leading-snug truncate">
                {t('contractModal.codeLabel')} {contract?.contract_code || contractInfo.contract_code || `HD-#${contractId}`}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-neighbor-600 hover:bg-neighbor-500 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              title={t('contractModal.printTitle')}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('contractModal.printButton')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition border border-white/15 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        
        <div className="contract-modal-body p-4 sm:p-8 bg-slate-100/70 overflow-y-auto flex-grow text-slate-800 text-xs sm:text-sm print:p-0 print:m-0 print:bg-white print:overflow-visible">
          {loading ? (
            <div className="py-16 text-center space-y-3 bg-white rounded-xl shadow-sm border border-slate-200">
              <Loader2 className="w-8 h-8 animate-spin text-teal-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-600">{t('contractModal.loading')}</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <div>{error}</div>
            </div>
          ) : contract ? (
            <div className="space-y-6 print:space-y-0">
              {successMsg && (
                <div className="print:hidden p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>{successMsg}</div>
                </div>
              )}

              
              <div
                className="contract-paper-canvas bg-white border border-slate-300 shadow-md sm:rounded-lg p-6 sm:p-14 sm:max-w-[900px] mx-auto text-black print:p-0 print:border-none print:shadow-none print:max-w-none print:m-0"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                
                <div className="text-center space-y-1 mb-8">
                  <p className="font-bold uppercase text-sm sm:text-base tracking-wide text-black">
                    CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                  </p>
                  <p className="font-bold text-sm sm:text-base text-black">
                    Độc lập - Tự do - Hạnh phúc
                  </p>
                  <div className="w-44 border-b border-black mx-auto mt-1 mb-6"></div>

                  <h1 className="text-xl sm:text-2xl font-bold uppercase tracking-tight text-black mt-4">
                    HỢP ĐỒNG GỬI GIỮ XE Ô TÔ
                  </h1>
                  <p className="text-sm font-semibold text-black mt-1">
                    Số: {contract.contract_code || contractInfo.contract_code} / HĐDV-PL
                  </p>
                </div>

                
                <p className="text-xs sm:text-sm leading-relaxed text-black mb-4">
                  Hôm nay, ngày {contractIssueDate.getDate()} tháng {contractIssueDate.getMonth() + 1} năm {contractIssueDate.getFullYear()}, tại {ownerInfo.facility_name || contract.reservation?.facility?.name} (Địa chỉ: {ownerInfo.facility_address || contract.reservation?.facility?.address}), hai bên gồm có:
                </p>

                
                <div className="space-y-4 text-xs sm:text-sm leading-relaxed text-black mb-6">
                  
                  <div className="space-y-1 pl-1">
                    <p className="font-bold uppercase text-black">1. BÊN A (BÊN NHẬN GỬI GIỮ XE Ô TÔ):</p>
                    <p className="pl-4">- Cơ sở bãi đỗ xe: <strong>{ownerInfo.facility_name || contract.reservation?.facility?.name}</strong></p>
                    <p className="pl-4">- Đại diện bởi: <strong>Ông (Bà) {ownerInfo.provider_name || contract.reservation?.facility?.provider?.full_name}</strong></p>
                    {ownerInfo.provider_id_card && <p className="pl-4">- Số CCCD: <strong>{ownerInfo.provider_id_card}</strong></p>}
                    <p className="pl-4">- Địa chỉ bãi xe: {ownerInfo.facility_address || contract.reservation?.facility?.address}</p>
                    <p className="pl-4">- Điện thoại liên hệ: {ownerInfo.provider_phone || contract.reservation?.facility?.provider?.phone_number || 'Chưa cập nhật'}</p>
                    {ownerInfo.provider_email && (
                      <p className="pl-4">- Email: {ownerInfo.provider_email}</p>
                    )}
                  </div>

                  
                  <div className="space-y-1 pl-1">
                    <p className="font-bold uppercase text-black">2. BÊN B (BÊN GỬI XE Ô TÔ):</p>
                    <p className="pl-4">- Ông (Bà): <strong>{customerInfo.customer_name || contract.reservation?.customer?.full_name}</strong></p>
                    <p className="pl-4">- Số CMND / Thẻ CCCD: <strong>{displayIdCard}</strong></p>
                    <p className="pl-4">- Địa chỉ thường trú / liên hệ: {displayAddress}</p>
                    <p className="pl-4">- Điện thoại liên hệ: {customerInfo.customer_phone || contract.reservation?.customer?.phone_number || 'Chưa cập nhật'}</p>
                    <p className="pl-4">- Email: {customerInfo.customer_email || contract.reservation?.customer?.email || 'Chưa cập nhật'}</p>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-black mb-6 italic">
                  Sau khi bàn bạc và thống nhất trên tinh thần tự nguyện, bình đẳng, hai bên nhất trí ký kết Hợp đồng gửi giữ xe ô tô với các điều khoản cụ thể sau đây:
                </p>

                
                <div className="space-y-1 mb-5">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 1. Đối tượng gửi, giữ</p>
                  <p className="pl-4 text-xs sm:text-sm text-black leading-relaxed">
                    1.1. Bên A đồng ý nhận trông giữ và Bên B đồng ý gửi phương tiện xe ô tô theo đúng quy cách thông tin sau:
                  </p>
                  <p className="pl-8 text-xs sm:text-sm text-black">- Loại phương tiện / Dòng xe: <strong>{translateVehicleTypeToVi(vehicleInfo.vehicle_type) || 'Ô tô'}</strong></p>
                  <p className="pl-8 text-xs sm:text-sm text-black">- Biển kiểm soát: <strong>{vehicleInfo.license_plate || vehicleInfo.vehicle_info_raw || contract.reservation?.vehicle_info}</strong></p>
                  <p className="pl-8 text-xs sm:text-sm text-black">- Vị trí gửi đỗ: <strong>{rentalInfo.parking_spot || 'Vị trí đỗ tự do trong bãi'}</strong> tại {ownerInfo.facility_name || contract.reservation?.facility?.name}.</p>
                </div>

                
                <div className="space-y-1 mb-5">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 2. Thời hạn, giá cả và phương thức thanh toán</p>
                  <p className="pl-4 text-xs sm:text-sm text-black leading-relaxed">
                    2.1. <strong>Thời hạn gửi giữ:</strong> Kể từ ngày <strong>{new Date(contract.start_date).toLocaleDateString('vi-VN')}</strong> đến hết ngày <strong>{new Date(contract.end_date).toLocaleDateString('vi-VN')}</strong>.
                  </p>
                  <p className="pl-4 text-xs sm:text-sm text-black leading-relaxed">
                    2.2. <strong>Giá dịch vụ trông giữ xe:</strong> <strong>{Number(contract.agreed_price || rentalInfo.agreed_price || 0).toLocaleString('vi-VN')} đồng/tháng/xe</strong>.
                  </p>
                  <p className="pl-4 text-xs sm:text-sm text-black leading-relaxed">
                    2.3. <strong>Thời hạn thanh toán:</strong> Bên B thực hiện thanh toán tiền dịch vụ định kỳ trước ngày <strong>{contract.payment_deadline_day || rentalInfo.payment_deadline_day || 5}</strong> hàng tháng.
                  </p>
                  <p className="pl-4 text-xs sm:text-sm text-black leading-relaxed">
                    2.4. <strong>Phương thức thanh toán:</strong> Thanh toán trực tuyến qua cổng hệ thống ParkLink hoặc nộp chuyển khoản/tiền mặt cho Bên A.
                  </p>
                </div>

                
                <div className="space-y-1 mb-5">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 3. Quyền và nghĩa vụ của Bên A</p>
                  <div className="pl-4 text-xs sm:text-sm text-black text-justify whitespace-pre-line leading-relaxed">
                    {formatNoticeInTerms(terms.owner_obligations ||
                      '- Yêu cầu bên gửi trả tiền dịch vụ trông giữ xe theo thỏa thuận.\n- Được chấm dứt hợp đồng trước thời hạn, nhưng phải báo trước cho bên B ít nhất 15 ngày.\n- Bảo quản xe ô tô theo đúng thỏa thuận, trả lại xe ô tô cho bên gửi theo đúng tình trạng như khi nhận giữ.\n- Chỉ được thay đổi cách bảo quản xe ô tô nếu việc thay đổi là cần thiết nhằm bảo quản tốt hơn xe ô tô đó, nhưng phải báo ngay cho bên gửi biết về việc thay đổi.\n- Thông báo kịp thời cho bên gửi biết về nguy cơ hư hỏng, tiêu hủy xe ô tô do tính chất của xe ô tô đó và yêu cầu bên gửi cho biết cách giải quyết trong một thời hạn; nếu hết thời hạn đó mà bên gửi không trả lời thì bên giữ có quyền thực hiện các biện pháp cần thiết để bảo quản và yêu cầu bên gửi thanh toán chi phí.\n- Quá thời gian thanh toán, bên A có quyền thu hồi vị trí gửi xe và yêu cầu bên B trả phí giữ xe.\n- Phải bồi thường thiệt hại, nếu làm mất, hư hỏng xe ô tô gửi giữ, trừ trường hợp bất khả kháng.\n- Bảo quản cẩn thận xe gửi giữ, không được sử dụng xe trong thời gian bảo quản.')}
                  </div>
                </div>

                
                <div className="space-y-1 mb-5">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 4. Quyền và nghĩa vụ của Bên B</p>
                  <div className="pl-4 text-xs sm:text-sm text-black text-justify whitespace-pre-line leading-relaxed">
                    {formatNoticeInTerms(terms.customer_obligations ||
                      '- Được chấm dứt hợp đồng trước thời hạn, nhưng phải báo trước cho bên A ít nhất 15 ngày.\n- Yêu cầu bồi thường thiệt hại, nếu bên giữ làm mất, hư hỏng xe ô tô gửi giữ, trừ trường hợp bất khả kháng.\n- Phải trả đủ tiền dịch vụ trông giữ xe đúng thời hạn và đúng phương thức đã thỏa thuận. Trường hợp đóng tiền trễ so với thời gian quy định hợp đồng quá 3 lần/năm thì mặc định thanh lý hợp đồng trước thời hạn và khách hàng phải nộp tiền nợ (nếu có).\n- Trả phí giữ xe khi hết hạn hợp đồng mà không kịp thời nhận lại xe đã gửi.\n- Bên B tự bảo quản chìa khoá xe, thẻ xe, tài sản, tư trang trong xe ô tô.\n- Thực hiện theo đúng nội quy của bãi đậu xe.')}
                  </div>
                </div>

                
                <div className="space-y-1 mb-5">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 5. Giải quyết tranh chấp</p>
                  <div className="pl-4 text-xs sm:text-sm text-black text-justify whitespace-pre-line leading-relaxed">
                    {terms.dispute_resolution ||
                      '- Hai bên cần chủ động thông báo cho nhau biết tình hình thực hiện hợp đồng, nếu có gì bất lợi phát sinh, các bên phải kịp thời thông báo cho nhau biết và tích cực giải quyết trên cơ sở thương lượng, bình đẳng, có lợi (có lập biên bản).\n- Trường hợp các bên không tự giải quyết được mới đưa việc tranh chấp ra Tòa án có thẩm quyền để giải quyết.'}
                  </div>
                </div>

                
                <div className="space-y-1 mb-8">
                  <p className="font-bold uppercase text-xs sm:text-sm text-black">Điều 6. Điều khoản chung và hiệu lực hợp đồng</p>
                  <div className="pl-4 text-xs sm:text-sm text-black text-justify whitespace-pre-line leading-relaxed">
                    {formatNoticeInTerms(terms.termination_conditions ||
                      `- Hợp đồng này có hiệu lực kể từ ngày hai bên hoàn tất ký xác nhận điện tử đến ngày ${new Date(contract.end_date).toLocaleDateString('vi-VN')}. Hợp đồng đương nhiên được thanh lý khi hai bên hoàn thành toàn bộ các nghĩa vụ theo nội dung Hợp đồng và hai bên không có nhu cầu thỏa thuận gia hạn hợp đồng.\n- Mỗi bên có quyền chấm dứt hợp đồng trước thời hạn nhưng phải báo trước cho bên kia ít nhất 15 ngày.\n- Hợp đồng này được lập dưới dạng hợp đồng điện tử có giá trị pháp lý theo quy định của Luật Giao dịch điện tử và Bộ luật Dân sự 2015 nước CHXHCN Việt Nam; mỗi bên lưu giữ một bản có giá trị như nhau để thực hiện.`)}
                  </div>
                </div>

                
                <div className="pt-6 border-t border-black mt-8">
                  <div className="grid grid-cols-2 gap-8 text-center text-xs sm:text-sm text-black">
                    
                    <div className="space-y-1">
                      <p className="font-bold uppercase">ĐẠI DIỆN BÊN A</p>
                      <p className="text-xs italic">(Ký, ghi rõ họ tên hoặc xác nhận điện tử)</p>
                      <div className="h-24 flex flex-col items-center justify-center">
                        <div className="border border-black px-3 py-1 text-xs font-semibold uppercase tracking-wider">
                          XÁC NHẬN ĐIỆN TỬ
                        </div>
                        <p className="text-[11px] text-black mt-1">
                          Ngày: {new Date(contract.provider_agreed_at || contract.created_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>
                      <p className="font-bold text-xs sm:text-sm pt-2">
                        {ownerInfo.provider_name || contract.reservation?.facility?.provider?.full_name}
                      </p>
                    </div>

                    
                    <div className="space-y-1">
                      <p className="font-bold uppercase">ĐẠI DIỆN BÊN B</p>
                      <p className="text-xs italic">(Ký, ghi rõ họ tên hoặc xác nhận điện tử)</p>
                      <div className="h-24 flex flex-col items-center justify-center">
                        {isActive || contract.customer_agreed_at ? (
                          <>
                            <div className="border border-black px-3 py-1 text-xs font-semibold uppercase tracking-wider">
                              XÁC NHẬN ĐIỆN TỬ
                            </div>
                            <p className="text-[11px] text-black mt-1">
                              Ngày: {new Date(contract.customer_agreed_at).toLocaleDateString('vi-VN')}
                            </p>
                          </>
                        ) : (
                          <p className="text-xs italic text-black">(Chờ khách hàng xác nhận điện tử)</p>
                        )}
                      </div>
                      <p className="font-bold text-xs sm:text-sm pt-2">
                        {customerInfo.customer_name || contract.reservation?.customer?.full_name}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              
              {isCustomer && isPendingSignature && (
                <div className="print:hidden w-full max-w-4xl mx-auto p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="border-b border-slate-100 pb-2.5">
                    <h5 className="text-xs font-bold text-slate-900 uppercase flex items-center gap-1.5 text-teal-800">
                      <ShieldCheck className="w-4 h-4 text-teal-600" />
                      {t('contractModal.signTitle')}
                    </h5>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {t('contractModal.signDesc')}
                    </p>
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                    <button
                      type="button"
                      onClick={() => setIsTermsAgreed(!isTermsAgreed)}
                      className="mt-0.5 text-teal-600 focus:outline-none shrink-0"
                    >
                      {isTermsAgreed ? (
                        <CheckSquare className="w-5 h-5 text-teal-600" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </button>
                    <span className="text-xs text-slate-700 leading-relaxed font-medium">
                      {t('contractModal.confirmBefore')} <strong>{customerInfo.customer_name || contract.reservation?.customer?.full_name}</strong>, {t('contractModal.confirmAfter')}
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!isTermsAgreed || accepting}
                    onClick={() => setConfirmModalOpen(true)}
                    className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition flex items-center justify-center gap-2"
                  >
                    {accepting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" /> {t('contractModal.signing')}
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" /> {t('contractModal.signNow')}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>

        
        <div className="print:hidden px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-50 text-gray-700 font-semibold text-xs rounded-xl border border-gray-300 transition shadow-2xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-gray-500" />
            <span>{t('contractModal.printButton')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 bg-neighbor-600 hover:bg-neighbor-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <Check className="w-4 h-4" />
            <span>{t('contractModal.close')}</span>
          </button>
        </div>
      </div>

      
      <ConfirmModal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        onConfirm={handleRequestSignOtp}
        title={t('contractDetail.modals.acceptTitle')}
        message={t('contractDetail.modals.acceptMsg')}
        confirmText={t('contractDetail.modals.acceptBtn')}
        cancelText={t('contractDetail.modals.acceptCancel')}
        type="primary"
        loading={sendingSignOtp}
      />

      <ContractOtpModal
        isOpen={signOtpModalOpen}
        onClose={() => setSignOtpModalOpen(false)}
        onConfirm={handleExecuteAccept}
        onResend={handleResendSignOtp}
        emailHint={signOtpEmailHint}
        title={isEn ? 'OTP Verification to Sign Contract' : 'Xác thực OTP ký hợp đồng'}
        description={
          isEn
            ? 'A 6-digit OTP code has been sent to your email. Please enter it to complete signing the e-contract.'
            : 'Hệ thống đã gửi mã OTP 6 chữ số tới email của bạn. Vui lòng nhập mã để hoàn tất ký hợp đồng điện tử.'
        }
        confirmLabel={isEn ? 'Verify & Sign Contract' : 'Xác nhận & Ký hợp đồng'}
        submitting={accepting}
        resending={sendingSignOtp}
        error={signOtpError}
      />
    </div>,
    document.body
  );
};

export default ContractDetailModal;
