export default function ReceiptPrintButton({ orderId }: { orderId: number }) {
    return (
        <div className="d-flex gap-2 flex-wrap justify-content-end">
            <a href={`/api/receipts/${orderId}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <i className="bi bi-file-earmark-pdf me-2"></i>เปิดใบเสร็จ PDF
            </a>
            <a href={`/api/receipts/${orderId}?download=1`} className="btn btn-outline-primary">
                <i className="bi bi-download me-2"></i>ดาวน์โหลด PDF
            </a>
        </div>
    );
}
