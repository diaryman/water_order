import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'

function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
        throw new Error('JWT_SECRET must contain at least 32 characters in production');
    }
    return new TextEncoder().encode(secret || 'water2-local-development-secret');
}

export async function middleware(request: NextRequest) {
    const jwtSecret = getJwtSecret();

    // Check if accessing admin routes
    if (request.nextUrl.pathname.startsWith('/admin')) {
        // Skip checking for login page itself
        if (request.nextUrl.pathname === '/admin/login') {
            return NextResponse.next()
        }

        // Check for admin session cookie
        const token = request.cookies.get('admin_session')?.value

        if (!token) {
            return NextResponse.redirect(new URL('/admin/login', request.url))
        }

        try {
            const { payload } = await jwtVerify(token, jwtSecret)
            if (payload.type !== 'admin') {
                return NextResponse.redirect(new URL('/admin/login', request.url))
            }
        } catch (err) {
            return NextResponse.redirect(new URL('/admin/login', request.url))
        }
    }

    return NextResponse.next()
}

export const config = {
    matcher: '/admin/:path*',
}
