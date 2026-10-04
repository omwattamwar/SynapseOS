"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { auth, db } from "@/lib/firebase"
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth"
import { doc, getDoc, setDoc, collection, getDocs, query, where } from "firebase/firestore"

export async function login(formData: FormData) {
  const email = (formData.get("email") as string || "").trim()
  const password = formData.get("password") as string

  if (!email || !password) {
    redirect("/login?message=" + encodeURIComponent("Please enter both email and password."))
  }

  let destination = "/dashboard"

  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password)
    const user = userCredential.user

    const docRef = doc(db, "profiles", user.uid)
    const docSnap = await getDoc(docRef)

    if (docSnap.exists()) {
      const profile = docSnap.data()
      
      if (profile.disabled) {
        redirect("/login?message=" + encodeURIComponent("Your account has been deactivated. Please contact an administrator."))
      }

      // Support for canonical schema (accountType) and legacy schema (role)
      const accountType = profile.accountType || (['student', 'faculty'].includes(profile.role?.toLowerCase()) ? 'user' : 'staff')
      let staffRole = profile.staffRole || (['admin', 'super_admin', 'super admin', 'maintenance'].includes(profile.role?.toLowerCase()) ? profile.role?.toLowerCase().replace(' ', '_') : null)
      
      // Legacy fix: recognized administrator email fallback
      if (profile.email === 'admin@vit.edu' && (!staffRole || staffRole === 'maintenance')) {
        staffRole = 'super_admin'
      }

      cookies().set(
        "synapseos-session",
        JSON.stringify({
          uid: user.uid,
          accountType,
          staffRole,
          role: staffRole || profile.role,
          email: profile.email,
          full_name: profile.full_name
        }),
        { secure: process.env.NODE_ENV === "production", httpOnly: true, path: "/" }
      )
      
      if (accountType === 'user') {
        destination = "/dashboard"
      } else if (accountType === 'staff') {
        destination = "/staff/dashboard"
      } else {
        destination = "/dashboard"
      }
    } else {
      // If profile does not exist yet, prevent access and direct to setup
      redirect("/login?message=" + encodeURIComponent("Account profile not found. Please register or contact an administrator."))
    }
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error
    }
    console.error("Login Error:", error)
    redirect("/login?message=" + encodeURIComponent("Invalid email or password."))
  }

  redirect(destination)
}

export async function signupUser(formData: FormData) {
  const email = (formData.get("email") as string || "").trim()
  const password = formData.get("password") as string
  const confirmPassword = formData.get("confirm_password") as string
  const full_name = (formData.get("full_name") as string || "").trim()
  const userType = (formData.get("userType") as string || "student").toLowerCase()
  const department = (formData.get("department") as string || "").trim()

  if (!email.includes("@")) {
    redirect("/signup?tab=user&message=" + encodeURIComponent("Invalid email format."))
  }

  if (password.length < 6) {
    redirect("/signup?tab=user&message=" + encodeURIComponent("Password must be at least 6 characters."))
  }

  if (confirmPassword && password !== confirmPassword) {
    redirect("/signup?tab=user&message=" + encodeURIComponent("Passwords do not match."))
  }

  if (!department) {
    redirect("/signup?tab=user&message=" + encodeURIComponent("Please select your academic department."))
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password)
    const user = userCredential.user

    await setDoc(doc(db, "profiles", user.uid), {
      uid: user.uid,
      full_name,
      email,
      accountType: "user",
      userType,
      department,
      created_at: new Date().toISOString(),
      profile_completion: 50,
      emailVerified: false
    })

    cookies().set(
      "synapseos-session",
      JSON.stringify({
        uid: user.uid,
        accountType: "user",
        userType,
        email,
        full_name
      }),
      { secure: process.env.NODE_ENV === "production", httpOnly: true, path: "/" }
    )
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error
    }
    console.error("Signup User Error:", error)
    let msg = "Could not create user account."
    if (error?.code === "auth/email-already-in-use") {
      msg = "An account with this email already exists. Please sign in."
    } else if (error?.code === "auth/invalid-email") {
      msg = "Invalid email format."
    } else if (error?.code === "auth/weak-password") {
      msg = "Password is too weak. Please choose at least 6 characters."
    }
    redirect("/signup?tab=user&message=" + encodeURIComponent(msg))
  }

  redirect("/dashboard")
}

export async function signupStaff(formData: FormData) {
  const email = (formData.get("email") as string || "").trim()
  const password = formData.get("password") as string
  const confirmPassword = formData.get("confirm_password") as string
  const full_name = (formData.get("full_name") as string || "").trim()
  const staffRoleType = (formData.get("staffRole") as string || "maintenance").toLowerCase()
  const department = (formData.get("department") as string || "").trim()
  const accessCode = (formData.get("accessCode") as string || "").trim()
  const phone = (formData.get("phone") as string || "").trim()

  if (password.length < 6) {
    redirect("/signup?tab=staff&role=" + staffRoleType + "&message=" + encodeURIComponent("Password must be at least 6 characters."))
  }

  if (confirmPassword && password !== confirmPassword) {
    redirect("/signup?tab=staff&role=" + staffRoleType + "&message=" + encodeURIComponent("Passwords do not match."))
  }

  let finalStaffRole = staffRoleType

  // Verify access codes depending on chosen role
  if (staffRoleType === "maintenance") {
    if (!department) {
      redirect("/signup?tab=staff&role=maintenance&message=" + encodeURIComponent("Please select your maintenance department."))
    }

    // Staff Access Code is completely OPTIONAL.
    // - Empty code -> registration succeeds normally with maintenance role.
    // - Valid code -> registration succeeds normally.
    // - Voluntary/unverified code -> registration still succeeds normally without blocking.
    finalStaffRole = "maintenance"
  } else if (staffRoleType === "admin") {
    // Administrator Code is completely OPTIONAL.
    // - Empty code -> registration succeeds normally.
    // - Valid code -> registration succeeds (with verified admin privileges).
    // - Voluntary/unverified code -> registration still succeeds normally without blocking.
    const expectedAdminCode = process.env.ADMIN_ACCESS_CODE || process.env.STAFF_ADMIN_CODE
    const isCodeVerified = Boolean(expectedAdminCode && accessCode && accessCode === expectedAdminCode)

    // Check if we need to bootstrap the FIRST super admin
    try {
      const profilesRef = collection(db, "profiles")
      const q = query(profilesRef, where("staffRole", "in", ["admin", "super_admin"]))
      const snapshot = await getDocs(q)

      const qLegacy = query(profilesRef, where("role", "in", ["admin", "super_admin"]))
      const snapshotLegacy = await getDocs(qLegacy)

      if ((snapshot.empty && snapshotLegacy.empty) || isCodeVerified) {
        finalStaffRole = "super_admin"
      } else {
        finalStaffRole = "admin"
      }
    } catch (e) {
      // Fallback: assign verified or regular admin role safely
      finalStaffRole = isCodeVerified ? "super_admin" : "admin"
    }
  }

  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password)
    const user = userCredential.user

    await setDoc(doc(db, "profiles", user.uid), {
      uid: user.uid,
      full_name,
      email,
      accountType: "staff",
      staffRole: finalStaffRole,
      department: staffRoleType === "maintenance" ? department : (department || "Administration"),
      phone: phone || "",
      availability_status: "available",
      created_at: new Date().toISOString(),
      profile_completion: 75
    })

    cookies().set(
      "synapseos-session",
      JSON.stringify({
        uid: user.uid,
        accountType: "staff",
        staffRole: finalStaffRole,
        role: finalStaffRole,
        email,
        full_name
      }),
      { secure: process.env.NODE_ENV === "production", httpOnly: true, path: "/" }
    )
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error
    }
    console.error("Signup Staff Error:", error)
    let msg = "Could not create staff account."
    if (error?.code === "auth/email-already-in-use") {
      msg = "An account with this email already exists. Please sign in."
    } else if (error?.code === "auth/invalid-email") {
      msg = "Invalid email format."
    } else if (error?.code === "auth/weak-password") {
      msg = "Password is too weak. Please choose at least 6 characters."
    }
    redirect("/signup?tab=staff&role=" + staffRoleType + "&message=" + encodeURIComponent(msg))
  }

  redirect("/staff/dashboard")
}

export async function resetPassword(formData: FormData) {
  const email = (formData.get("email") as string || "").trim()
  try {
    await sendPasswordResetEmail(auth, email)
    redirect("/login?message=" + encodeURIComponent("Password reset email sent. Please check your inbox."))
  } catch (error: any) {
    if (error?.message === 'NEXT_REDIRECT' || error?.digest?.startsWith('NEXT_REDIRECT')) {
      throw error
    }
    redirect("/login?message=" + encodeURIComponent("Could not send password reset email: " + (error?.message || "unknown error")))
  }
}

export async function logout() {
  cookies().delete("synapseos-session")
  redirect("/login")
}
