<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Receipt {{ $p->reference ?? ('T' . $t->id) }} | {{ $company }}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#eef3f8;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#13233a}
  .sheet{max-width:640px;margin:28px auto;background:#fff;border-radius:16px;padding:32px;box-shadow:0 10px 30px rgba(19,35,58,.08)}
  header{display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:2px solid #e3ebf3;padding-bottom:18px}
  header img{max-height:54px;max-width:200px}
  header .doc{text-align:right}
  header .doc b{display:block;font-size:1.25rem}
  .paid{display:inline-block;margin-top:4px;padding:3px 12px;border-radius:99px;font-weight:700;font-size:.85rem;background:#e2f6ea;color:#14713c}
  .paid.ref{background:#fdecec;color:#a12828}
  .amount{font-size:2rem;font-weight:800;margin:22px 0 4px}
  table{width:100%;border-collapse:collapse;margin-top:14px}
  th,td{text-align:left;padding:9px 0;border-bottom:1px solid #edf1f5;vertical-align:top}
  th{width:42%;color:#5b6b80;font-weight:500}
  .safe{margin-top:22px;padding:12px 14px;border-radius:12px;background:#fff7e6;color:#6b4a00;font-size:.9rem}
  footer{margin-top:20px;color:#5b6b80;font-size:.85rem}
  .actions{max-width:640px;margin:0 auto 28px;text-align:center}
  .actions button{font:inherit;font-weight:600;border:0;border-radius:10px;padding:10px 22px;background:#1f7aa6;color:#fff;cursor:pointer}
  @media print{body{background:#fff}.sheet{box-shadow:none;margin:0;max-width:none}.actions{display:none}}
</style>
</head>
<body>
<main class="sheet">
  <header>
    <img src="{{ $logo }}" alt="{{ $company }}">
    <div class="doc"><b>Payment receipt</b>
      @if ($t->payment_status === 'refunded')<span class="paid ref">REFUNDED</span>@else<span class="paid">PAID</span>@endif
    </div>
  </header>
  <div class="amount">{{ $amount }}</div>
  <div>Tour booking fee</div>
  <table>
    <tr><th>Payment reference</th><td>{{ $p->reference ?? $t->payment_ref ?? '—' }}</td></tr>
    <tr><th>Paid on</th><td>{{ $t->paid_at ? \Illuminate\Support\Carbon::parse($p->paid_at ?? $t->paid_at)->format('j F Y, H:i') : '—' }}</td></tr>
    <tr><th>Paid with</th><td>{{ $channel }}</td></tr>
    <tr><th>Customer</th><td>{{ $t->name }}</td></tr>
    <tr><th>Property</th><td>{{ $t->property_title }}</td></tr>
    <tr><th>Tour</th><td>{{ $when }} ({{ $t->tour_type === 'video' ? 'video call' : 'in person' }})</td></tr>
    <tr><th>Booking reference</th><td>T{{ $t->id }}</td></tr>
  </table>
  <p class="safe"><b>Stay safe:</b> {{ $scam }}</p>
  <footer>{{ $company }}@if ($address) · {{ $address }}@endif @if ($phone) · {{ $phone }}@endif @if ($email) · {{ $email }}@endif<br>
    This receipt was issued electronically and is valid without a signature.</footer>
</main>
<div class="actions"><button type="button" id="print">Print or save as PDF</button></div>
<script src="{{ asset('receipt.js') }}"></script>
</body>
</html>
