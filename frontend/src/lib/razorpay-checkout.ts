export type RazorpayCheckoutSuccess = {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: string, handler: (response: { error?: { description?: string } }) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser environment"));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Failed to load Razorpay Checkout")), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Razorpay Checkout"));
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  orderId: string;
  amountMinor: number;
  currency: string;
  bookingReference: string;
  prefill?: { name?: string; email?: string };
}): Promise<RazorpayCheckoutSuccess> {
  await loadRazorpayScript();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error("Razorpay Checkout SDK is unavailable");
  }

  return new Promise((resolve, reject) => {
    const rzp = new RazorpayCtor({
      key: params.keyId,
      amount: params.amountMinor,
      currency: params.currency,
      name: "BookMyVendor",
      description: `Booking ${params.bookingReference}`,
      order_id: params.orderId,
      prefill: params.prefill,
      theme: { color: "#8B5E3C" },
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        resolve({
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          reject(new Error("Payment popup closed before completion"));
        },
      },
    });

    rzp.on("payment.failed", (resp) => {
      reject(new Error(resp.error?.description || "Razorpay payment failed"));
    });
    rzp.open();
  });
}
