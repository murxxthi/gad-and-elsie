import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { confirmOrderAndIssueTickets } from "@/lib/tickets";

interface DarajaCallbackItem {
  Name: string;
  Value?: string | number;
}

interface DarajaCallbackBody {
  Body?: {
    stkCallback?: {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResultCode?: number;
      ResultDesc?: string;
      CallbackMetadata?: {
        Item?: DarajaCallbackItem[];
      };
    };
  };
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as DarajaCallbackBody;
    const stkCallback = payload?.Body?.stkCallback;

    if (!stkCallback?.CheckoutRequestID) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Ignored" });
    }

    const order = await prisma.order.findUnique({
      where: { checkoutRequestId: stkCallback.CheckoutRequestID },
    });

    if (!order) {
      return NextResponse.json({ ResultCode: 0, ResultDesc: "Order not found" });
    }

    if (stkCallback.ResultCode === 0) {
      const items = stkCallback.CallbackMetadata?.Item || [];
      const receiptItem = items.find((i) => i.Name === "MpesaReceiptNumber");
      const mpesaReceipt =
        typeof receiptItem?.Value === "string"
          ? receiptItem.Value
          : `MPESA-${Date.now()}`;

      await confirmOrderAndIssueTickets({
        orderId: order.id,
        mpesaReceiptNumber: mpesaReceipt,
        paymentMode: "DARAJA_SANDBOX",
      });
    } else if (order.status === "PENDING") {
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "FAILED",
          failureReason: stkCallback.ResultDesc || "M-Pesa payment was not completed",
        },
      });
    }

    return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    console.error("Daraja callback error:", err);
    return NextResponse.json({ ResultCode: 0, ResultDesc: "Handled" });
  }
}
