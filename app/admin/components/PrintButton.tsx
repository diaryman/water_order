export default function PrintButton({ orderId }: { orderId: number }) {
    return (
        <div className="d-flex justify-content-center gap-2 flex-wrap">
            <a href={`/api/receipts/${orderId}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">
                <i className="bi bi-file-earmark-pdf me-2"></i>เปิดใบเสร็จ PDF
            </a>
            <a href={`/api/receipts/${orderId}?download=1`} className="btn btn-outline-primary btn-lg">
                <i className="bi bi-download me-2"></i>ดาวน์โหลด PDF
            </a>
        </div>
    );
}
