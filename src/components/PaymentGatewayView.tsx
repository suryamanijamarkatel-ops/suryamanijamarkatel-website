import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Smartphone,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { clampText, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFileToDataUrl } from '../lib/imageUpload';
import {
  SCHEMA_LIMITS,
  type PaymentGateway,
  type PaymentSubmission,
  type SiteMediaId,
} from '../types/course';
import type { AppView } from './Navbar';

interface PaymentGatewayViewProps {
  onNavigate: (view: AppView) => void;
}

const GATEWAYS: {
  id: PaymentGateway;
  name: string;
  subtitle: string;
  icon: typeof Wallet;
}[] = [
  { id: 'esewa', name: 'eSewa डिजिटल वालेट', subtitle: 'तत्काल QR वा ID ट्रान्सफर', icon: Wallet },
  { id: 'khalti', name: 'Khalti भुक्तानी', subtitle: 'नेपालभर तुरुन्त अनलाइन पेमेन्ट', icon: Smartphone },
  { id: 'connectips', name: 'ConnectIPS / बैंक QR', subtitle: 'बैंक खाता वा मोबाइल बैंकिङ', icon: Building2 },
  { id: 'card', name: 'अन्तर्राष्ट्रिय कार्ड (Visa/Master)', subtitle: 'विदेशबाट अध्ययन गर्ने विद्यार्थीका लागि', icon: CreditCard },
];

function getQrMediaId(gateway: PaymentGateway): SiteMediaId | null {
  if (gateway === 'esewa') return 'esewa_qr';
  if (gateway === 'khalti') return 'khalti_qr';
  if (gateway === 'connectips') return 'bank_qr';
  return null;
}

function formatWhatsappDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '9779845235126';
  if (digits.length === 10 && digits.startsWith('9')) return `977${digits}`;
  return digits;
}

function buildWhatsappVerificationUrl(
  adminWhatsapp: string,
  details: {
    userName: string;
    payerEmail: string;
    payerPhone: string;
    gateway: PaymentGateway;
    amountNpr: number;
    transactionRef: string;
    remarks: string;
  },
): string {
  const phone = formatWhatsappDigits(adminWhatsapp);
  const gatewayLabel =
    details.gateway === 'esewa'
      ? 'eSewa'
      : details.gateway === 'khalti'
        ? 'Khalti'
        : details.gateway === 'connectips'
          ? 'ConnectIPS / Bank QR'
          : 'International Card';

  const lines = [
    'नमस्कार गुरु/एडमिन!',
    'मैले संस्कृत भाषा अनलाइन कक्षाको शुल्क भुक्तानी गरेको छु। कृपया मेरो विवरण WhatsApp मार्फत प्रमाणिकरण गरिदिनुहोस्:',
    '',
    `नाम: ${details.userName}`,
    `इमेल: ${details.payerEmail}`,
    `फोन: ${details.payerPhone}`,
    `भुक्तानी माध्यम: ${gatewayLabel}`,
    `रकम: NPR ${details.amountNpr.toLocaleString('en-US')}`,
    `Transaction Code: ${details.transactionRef}`,
    ...(details.remarks ? [`कैफियत: ${details.remarks}`] : []),
  ];
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function PaymentGatewayView({ onNavigate }: PaymentGatewayViewProps) {
  const {
    firebaseUser,
    userProfile,
    privateInfo,
    courseSettings,
    siteConfig,
    siteMedia,
    isAdmin,
    hasCourseAccess,
    signInWithGoogle,
    authBusy,
    saveSiteMedia,
  } = useAuth();

  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway>('esewa');
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [qrStatusMsg, setQrStatusMsg] = useState<string | null>(null);

  const [myPayments, setMyPayments] = useState<PaymentSubmission[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  useEffect(() => {
    if (privateInfo?.phone) {
      setPayerPhone(privateInfo.phone);
    }
  }, [privateInfo?.phone]);

  const loadMyPayments = async (uid: string) => {
    setLoadingPayments(true);
    const path = 'payments';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', uid),
        limit(20),
      );
      const snap = await getDocs(q);
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<PaymentSubmission, 'id'>), id: d.id }))
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      setMyPayments(items);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    } finally {
      setLoadingPayments(false);
    }
  };

  useEffect(() => {
    if (firebaseUser?.uid) {
      void loadMyPayments(firebaseUser.uid);
    } else {
      setMyPayments([]);
    }
  }, [firebaseUser?.uid]);

  const gatewayInstruction = useMemo(() => {
    switch (selectedGateway) {
      case 'esewa':
        return {
          title: 'eSewa ID / फोन नम्बर',
          value: courseSettings.esewaId,
          note: `रु. ${courseSettings.feeNpr.toLocaleString('en-US')} eSewa QR स्क्यान गरी वा ID मा पठाएर प्राप्त Transaction Code तल भर्नुहोस्।`,
        };
      case 'khalti':
        return {
          title: 'Khalti ID / फोन नम्बर',
          value: courseSettings.khaltiId,
          note: `रु. ${courseSettings.feeNpr.toLocaleString('en-US')} Khalti QR स्क्यान गरी वा ID मा पठाएर प्राप्त Reference ID तल राख्नुहोस्।`,
        };
      case 'connectips':
        return {
          title: 'बैंक खाता विवरण',
          value: courseSettings.bankAccount,
          note: 'बैंक QR स्क्यान वा ConnectIPS बाट रकम पठाएपछि भौचर/Reference कोड तल पठाउनुहोस्।',
        };
      case 'card':
        return {
          title: 'अन्तर्राष्ट्रिय शुल्क (Card)',
          value: `USD $${courseSettings.feeUsd} (वा NPR ${courseSettings.feeNpr.toLocaleString('en-US')})`,
          note: 'कार्ड पेमेन्ट पूरा गरी प्राप्त अर्डर/ट्रान्जेक्सन कोड तल प्रविष्ट गर्नुहोस्।',
        };
    }
  }, [selectedGateway, courseSettings]);

  const activeQrId = getQrMediaId(selectedGateway);
  const activeQrDataUrl = activeQrId ? siteMedia[activeQrId] : undefined;

  const handleUploadQrFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeQrId || !isAdmin) return;
    setUploadingQr(true);
    setQrStatusMsg(null);
    setSubmitError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 460);
      await saveSiteMedia(activeQrId, compressed);
      setQrStatusMsg('QR कोड सफलतापूर्वक अपलोड र सुरक्षित गरियो। अब सबै विद्यार्थीले यो QR देख्नेछन्।');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'QR अपलोड गर्न समस्या भयो।');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userProfile) return;
    setSubmitError(null);
    setSubmitSuccess(null);
    setLastWhatsappUrl(null);

    const cleanPhone = clampText(payerPhone, SCHEMA_LIMITS.PHONE_MAX);
    const cleanRef = clampText(transactionRef, SCHEMA_LIMITS.TRANSACTION_REF_MAX);
    const cleanRemarks = clampText(remarks, SCHEMA_LIMITS.REMARKS_MAX);
    const payerEmail = clampText(
      firebaseUser.email || privateInfo?.email || 'student@sanskrit.edu',
      SCHEMA_LIMITS.EMAIL_MAX,
    );
    const cleanUserName = clampText(userProfile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);

    if (cleanPhone.length < 5) {
      setSubmitError('कृपया कम्तीमा ५ अङ्कको सम्पर्क फोन नम्बर प्रविष्ट गर्नुहोस्।');
      return;
    }
    if (cleanRef.length < 3) {
      setSubmitError('कृपया मान्य Transaction / Reference Code प्रविष्ट गर्नुहोस्।');
      return;
    }

    setSubmitting(true);
    const paymentId = `pay_${Date.now()}_${firebaseUser.uid.slice(0, 8)}`;
    const path = `payments/${paymentId}`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'payments', paymentId), {
        userId: firebaseUser.uid,
        userName: cleanUserName,
        payerEmail,
        payerPhone: cleanPhone,
        gateway: selectedGateway,
        transactionRef: cleanRef,
        amountNpr: courseSettings.feeNpr,
        remarks: cleanRemarks,
        status: 'pending',
        reviewedBy: '',
        reviewNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (userProfile.accessStatus === 'none' || userProfile.accessStatus === 'revoked') {
        batch.update(doc(db, 'users', firebaseUser.uid), {
          accessStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'users', firebaseUser.uid, 'private', 'info'), {
        email: payerEmail,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const whatsappUrl = buildWhatsappVerificationUrl(siteConfig.adminWhatsapp, {
        userName: cleanUserName,
        payerEmail,
        payerPhone: cleanPhone,
        gateway: selectedGateway,
        amountNpr: courseSettings.feeNpr,
        transactionRef: cleanRef,
        remarks: cleanRemarks,
      });

      setLastWhatsappUrl(whatsappUrl);
      setTransactionRef('');
      setRemarks('');
      setSubmitSuccess(
        'तपाईंको पेमेन्ट विवरण वेबसाइटमा सुरक्षित गरियो! अब तलको बटन थिचेर WhatsApp मार्फत एडमिनलाई तत्काल प्रमाणिकरण म्यासेज पठाउनुहोस्।',
      );
      await loadMyPayments(firebaseUser.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      {/* Header & Access Status Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-indigo-800">
            अनलाइन पेमेन्ट गेटवे, QR र WhatsApp प्रमाणिकरण प्रणाली
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900">
            कोर्स शुल्क भुक्तानी तथा पहुँच अनुमति
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            eSewa, Khalti वा बैंक QR स्क्यान गरी शुल्क पठाउनुहोस् र कोड भरेर पठाएपछि एडमिनले WhatsApp वा ड्यासबोर्डबाट रूजु गरी २२ वटै भिडियो खुला गरिदिनुहुनेछ।
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 min-w-[260px]">
          <p className="text-xs text-slate-500 mb-1">तपाईंको वर्तमान पहुँच स्थिति</p>
          {!firebaseUser ? (
            <p className="text-base font-semibold text-slate-900">लगइन गरिएको छैन</p>
          ) : hasCourseAccess ? (
            <div className="space-y-2">
              <p className="inline-flex items-center gap-2 text-base font-semibold text-emerald-700">
                <CheckCircle2 className="w-5 h-5" />
                पहुँच स्वीकृत (Active)
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('classroom')}
                  className="text-xs font-medium text-indigo-800 hover:underline cursor-pointer"
                >
                  कक्षा कक्षमा जानुहोस् →
                </button>
              </div>
            </div>
          ) : userProfile?.accessStatus === 'pending' ? (
            <p className="inline-flex items-center gap-2 text-base font-semibold text-amber-700">
              <Clock className="w-5 h-5" />
              एडमिन स्वीकृति बाँकी (Pending)
            </p>
          ) : (
            <p className="inline-flex items-center gap-2 text-base font-semibold text-slate-800">
              <ShieldCheck className="w-5 h-5 text-slate-500" />
              भुक्तानी आवश्यक (Locked)
            </p>
          )}
        </div>
      </div>

      {!firebaseUser ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            भुक्तानी विवरण पठाउन पहिले लगइन गर्नुहोस्
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            तपाईंको भुक्तानी र २२ वटा पाठको प्रगति तपाईंको व्यक्तिगत Google खातामा सुरक्षित रहन्छ।
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={authBusy}
            className="px-6 py-2.5 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer"
          >
            Google बाट लगइन गर्नुहोस्
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Gateway Checkout Form + QR Scanner */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                १. भुक्तानी माध्यम छान्नुहोस्
              </h2>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                कुल शुल्क: NPR {courseSettings.feeNpr.toLocaleString('en-US')} / USD ${courseSettings.feeUsd}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {GATEWAYS.map((gw) => {
                const Icon = gw.icon;
                const active = selectedGateway === gw.id;
                return (
                  <button
                    key={gw.id}
                    type="button"
                    onClick={() => {
                      setSelectedGateway(gw.id);
                      setQrStatusMsg(null);
                    }}
                    className={`p-4 text-left rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-indigo-700 bg-indigo-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        active ? 'text-indigo-800' : 'text-slate-500'
                      }`}
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{gw.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{gw.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Recipient Instructions + QR Display / Admin Upload */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5 flex-1">
                <p className="text-xs font-medium text-slate-500">{gatewayInstruction.title}</p>
                <p className="text-base font-semibold font-mono-tabular text-slate-900 select-all">
                  {gatewayInstruction.value}
                </p>
                <p className="text-xs text-slate-600 pt-1 leading-relaxed">
                  {gatewayInstruction.note}
                </p>
                {qrStatusMsg && (
                  <p className="text-xs text-emerald-700 font-medium pt-1">{qrStatusMsg}</p>
                )}
              </div>

              {activeQrId && (
                <div className="flex flex-col items-center gap-2 shrink-0">
                  {activeQrDataUrl ? (
                    <div className="w-36 h-36 bg-white border border-slate-200 rounded-xl p-1.5 flex items-center justify-center overflow-hidden">
                      <img
                        src={activeQrDataUrl}
                        alt={`${selectedGateway} QR कोड`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-36 h-36 bg-white border border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-3 text-center text-slate-400">
                      <QrCode className="w-8 h-8 mb-1.5" />
                      <span className="text-[11px] leading-snug">
                        QR कोड राखिएको छैन
                      </span>
                    </div>
                  )}

                  {activeQrDataUrl && (
                    <span className="text-[11px] text-slate-500">
                      QR स्क्यान गरी भुक्तानी गर्नुहोस्
                    </span>
                  )}

                  {isAdmin && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingQr ? 'अपलोड हुँदै...' : 'QR अपलोड / परिवर्तन'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingQr}
                        onChange={(e) => void handleUploadQrFile(e)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Payment Verification Submission Form */}
            <form onSubmit={(e) => void handleSubmitPayment(e)} className="space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                २. भुक्तानी प्रमाण (Transaction Reference) पठाउनुहोस्
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    सम्पर्क फोन नम्बर *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="९८XXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Transaction / Reference Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.TRANSACTION_REF_MAX}
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="कोड राख्नुहोस्"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  थप कैफियत (ऐच्छिक)
                </label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_LIMITS.REMARKS_MAX}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="भुक्तानी पठाउनेको नाम वा समय उल्लेख गर्न सक्नुहुन्छ..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-700"
                />
              </div>

              {submitError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {submitError}
                </p>
              )}
              {submitSuccess && (
                <div className="text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <p>{submitSuccess}</p>
                  {lastWhatsappUrl && (
                    <a
                      href={lastWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>WhatsApp मार्फत प्रमाणिकरणको लागि म्यासेज पठाउनुहोस्</span>
                    </a>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-6 py-3 text-sm font-medium text-white bg-indigo-800 hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'पठाउँदैछ...' : 'पेमेन्ट विवरण पेश गर्नुहोस्'}
              </button>
            </form>
          </div>

          {/* Right: Student's Payment History */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                मेरा भुक्तानी अभिलेखहरू
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                विवरण वेबसाइटमा सुरक्षित रहन्छ र एडमिन स्वीकृति पछि स्वीकृत (Approved) मा बदलिन्छ
              </p>
            </div>

            {loadingPayments ? (
              <div className="p-6 text-sm text-slate-500">अभिलेख लोड हुँदैछ...</div>
            ) : myPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                अहिलेसम्म कुनै पेमेन्ट पेश गरिएको छैन।
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {myPayments.map((pay) => {
                  const itemWhatsappUrl = buildWhatsappVerificationUrl(
                    siteConfig.adminWhatsapp,
                    {
                      userName: pay.userName,
                      payerEmail: pay.payerEmail,
                      payerPhone: pay.payerPhone,
                      gateway: pay.gateway,
                      amountNpr: pay.amountNpr,
                      transactionRef: pay.transactionRef,
                      remarks: pay.remarks,
                    },
                  );
                  return (
                    <div key={pay.id} className="p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {pay.transactionRef}
                        </span>
                        {pay.status === 'approved' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            स्वीकृत (Approved)
                          </span>
                        ) : pay.status === 'rejected' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                            <XCircle className="w-3.5 h-3.5" />
                            अस्वीकृत (Rejected)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            प्रमाणीकरण बाँकी
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 tabular-nums">
                        <span className="uppercase">{pay.gateway}</span>
                        <span aria-hidden="true">·</span>
                        <span>NPR {pay.amountNpr.toLocaleString('en-US')}</span>
                      </div>
                      {pay.status === 'pending' && (
                        <div>
                          <a
                            href={itemWhatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp बाट एडमिनलाई पठाउनुहोस्</span>
                          </a>
                        </div>
                      )}
                      {pay.reviewNote && (
                        <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-2">
                          एडमिन टिप्पणी: {pay.reviewNote}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
